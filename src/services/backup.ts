import { supabase } from '@/lib/supabase';
import type {
  CollectionActivity,
  Payment,
  PaymentReversal,
  Student,
  StudentDue,
} from '@/types';

export interface BackupData {
  exported_at: string;
  version: string;
  students: Student[];
  activities: CollectionActivity[];
  student_dues: StudentDue[];
  payments: Payment[];
  reversals: PaymentReversal[];
}

export interface BackupIssue {
  severity: 'error' | 'warning';
  category: string;
  message: string;
  details?: unknown;
}

export interface BackupConflict {
  collection: string;
  conflictCount: number;
  existingIds: string[];
  incomingIds: string[];
  error?: string;
}

export interface ImportCounts {
  students: number;
  activities: number;
  student_dues: number;
  payments: number;
  reversals: number;
}

export interface ImportResult {
  success: boolean;
  error: string | null;
  counts: ImportCounts | null;
  conflicts?: BackupConflict[];
  issues?: BackupIssue[];
}

export interface BackupPreviewCounts {
  students: number;
  activities: number;
  student_dues: number;
  payments: number;
  reversals: number;
}

export interface BackupPreview {
  valid: boolean;
  errors: BackupIssue[];
  warnings: BackupIssue[];
  counts: BackupPreviewCounts;
  conflicts: BackupConflict[];
  intraPayloadIssues: BackupIssue[];
}

const BACKUP_PAGE_SIZE = 1000;

/**
 * Backup / restore service.
 *
 * The restore flow is deliberately strict:
 *
 *  1. Structure validation (file schema + per-record fields).
 *  2. Intra-payload checks (duplicate ids, orphan references).
 *  3. DB conflict detection (backup ids that already exist in the DB).
 *  4. Preview shown to the user BEFORE confirmation.
 *  5. Confirmation required before any write.
 *  6. Writes applied in dependency order with a best-effort rollback so a
 *     failed step normally does not leave the database in a partial state.
 *
 * IMPORTANT: a Supabase browser client cannot wrap multiple REST requests in a
 * real PostgreSQL transaction. The rollback below is compensation, not a
 * guarantee. See docs/atomic-restore-proposal.md for the RPC/migration proposal
 * that would make restore truly atomic (NOT APPLIED).
 */
export class BackupService {
  /**
   * Reads every row from a table, paging with `.range()` so PostgREST's
   * per-request limit never truncates an export or conflict check.
   */
  private async fetchAllRows<T>(
    table: string,
    columns = '*'
  ): Promise<{ data: T[]; error: { message: string } | null }> {
    const rows: T[] = [];

    // Safety bound: 1,000 pages (1,000,000 rows).
    for (let page = 0; page < 1000; page++) {
      const { data, error } = await supabase
        .from(table)
        .select(columns)
        .order('id', { ascending: true })
        .range(page * BACKUP_PAGE_SIZE, (page + 1) * BACKUP_PAGE_SIZE - 1);

      if (error) {
        return { data: rows, error: { message: this.describeDbError(error) } };
      }

      const pageRows = (data || []) as T[];
      rows.push(...pageRows);

      if (pageRows.length < BACKUP_PAGE_SIZE) break;
    }

    return { data: rows, error: null };
  }

  async exportAll() {
    const [studentsResult, activitiesResult, duesResult, paymentsResult, reversalsResult] =
      await Promise.all([
        this.fetchAllRows<Student>('students'),
        this.fetchAllRows<CollectionActivity>('collection_activities'),
        this.fetchAllRows<StudentDue>('student_dues'),
        this.fetchAllRows<Payment>('payments'),
        this.fetchAllRows<PaymentReversal>('payment_reversals'),
      ]);

    const error =
      studentsResult.error ||
      activitiesResult.error ||
      duesResult.error ||
      paymentsResult.error ||
      reversalsResult.error ||
      null;

    if (error) {
      return { data: null, error };
    }

    const data: BackupData = {
      exported_at: new Date().toISOString(),
      version: '1.0',
      students: studentsResult.data,
      activities: activitiesResult.data,
      student_dues: duesResult.data,
      payments: paymentsResult.data,
      reversals: reversalsResult.data,
    };

    return { data, error: null };
  }

  /** Structured import. Returns a detailed result instead of a bare object. */
  async importAll(input: unknown): Promise<ImportResult> {
    const errors = this.validateBackupData(input);
    if (errors.length > 0) {
      return { success: false, error: errors[0].message, counts: null, issues: errors };
    }

    const data = input as BackupData;
    const intraIssues = this.detectIntraPayloadIssues(data);
    if (intraIssues.length > 0) {
      return { success: false, error: 'Backup contains invalid records.', counts: null, issues: intraIssues };
    }

    const conflicts = await this.detectDbConflicts(data);
    const conflictCount = conflicts.reduce((acc, c) => acc + c.conflictCount, 0);
    if (conflictCount > 0) {
      return { success: false, error: 'Backup conflicts with existing records.', counts: null, conflicts, issues: intraIssues };
    }

    const snapshot = await this.snapshotByIds(data);
    const steps = [
      { table: 'students', ids: data.students.map((s) => s.id).filter(Boolean) as string[], run: () => supabase.from('students').upsert(data.students, { onConflict: 'id' }) },
      { table: 'collection_activities', ids: data.activities.map((a) => a.id).filter(Boolean) as string[], run: () => supabase.from('collection_activities').upsert(data.activities, { onConflict: 'id' }) },
      { table: 'student_dues', ids: data.student_dues.map((d) => d.id).filter(Boolean) as string[], run: () => supabase.from('student_dues').upsert(data.student_dues, { onConflict: 'id' }) },
      { table: 'payments', ids: data.payments.map((p) => p.id).filter(Boolean) as string[], run: () => supabase.from('payments').upsert(data.payments, { onConflict: 'id' }) },
      { table: 'payment_reversals', ids: data.reversals?.map((r) => r.id).filter(Boolean) as string[], run: () => supabase.from('payment_reversals').upsert(data.reversals ?? [], { onConflict: 'id' }) },
    ];

    for (let i = 0; i < steps.length; i++) {
      const step = steps[i];
      const result = await step.run();
      if (result.error) {
        // Compensate every applied step (best effort; not a DB transaction).
        const rollbackIssues = await this.rollback(snapshot, steps, i);
        return {
          success: false,
          error: this.describeDbError(result.error),
          counts: null,
          issues: rollbackIssues.length > 0 ? rollbackIssues : undefined,
        };
      }
    }

    return {
      success: true,
      error: null,
      counts: {
        students: data.students.length,
        activities: data.activities.length,
        student_dues: data.student_dues.length,
        payments: data.payments.length,
        reversals: data.reversals?.length ?? 0,
      },
    };
  }

  /** Builds a preview the UI shows before the user confirms. */
  async buildBackupPreview(input: unknown): Promise<BackupPreview> {
    const errors = this.validateBackupData(input);
    const warnings: BackupIssue[] = [];
    let intraIssues: BackupIssue[] = [];
    let conflicts: BackupConflict[] = [];
    const counts: BackupPreviewCounts = {
      students: 0,
      activities: 0,
      student_dues: 0,
      payments: 0,
      reversals: 0,
    };

    if (errors.length === 0) {
      const data = input as BackupData;
      intraIssues = this.detectIntraPayloadIssues(data);
      counts.students = data.students.length;
      counts.activities = data.activities.length;
      counts.student_dues = data.student_dues.length;
      counts.payments = data.payments.length;
      counts.reversals = data.reversals?.length ?? 0;
      conflicts = await this.detectDbConflicts(data);
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      counts,
      conflicts,
      intraPayloadIssues: intraIssues,
    };
  }

  /** Detailed structural validation (public, called by the UI preview). */
  validateBackupData(input: unknown): BackupIssue[] {
    const errors: BackupIssue[] = [];
    if (!isRecord(input)) {
      errors.push({ severity: 'error', category: 'root', message: 'Backup data must be an object.' });
      return errors;
    }
    const record = input as Record<string, unknown>;
    if (!isNonEmptyString(record.exported_at)) {
      errors.push({ severity: 'error', category: 'root', message: 'Missing or invalid "exported_at".' });
    }
    if (!isNonEmptyString(record.version)) {
      errors.push({ severity: 'error', category: 'root', message: 'Missing or invalid "version".' });
    }

    const collections: { key: string; items: Record<string, unknown>[] }[] = [
      { key: 'students', items: isArrayOfRecords(record.students) ? record.students : [] },
      { key: 'activities', items: isArrayOfRecords(record.activities) ? record.activities : [] },
      { key: 'student_dues', items: isArrayOfRecords(record.student_dues) ? record.student_dues : [] },
      { key: 'payments', items: isArrayOfRecords(record.payments) ? record.payments : [] },
      { key: 'reversals', items: isArrayOfRecords(record.reversals) ? record.reversals : [] },
    ];

    for (const collection of collections) {
      if (!isArrayOfRecords(record[collection.key])) {
        errors.push({ severity: 'error', category: collection.key, message: `Missing or invalid collection "${collection.key}".` });
      }
    }

    for (const item of collections[0].items) {
      validateStudent(item, collections[0].items.indexOf(item), errors);
    }
    for (const item of collections[1].items) {
      validateActivity(item, collections[1].items.indexOf(item), errors);
    }
    for (const item of collections[2].items) {
      validateStudentDue(item, collections[2].items.indexOf(item), errors);
    }
    for (const item of collections[3].items) {
      validatePayment(item, collections[3].items.indexOf(item), errors);
    }
    for (const item of collections[4].items) {
      validateReversal(item, collections[4].items.indexOf(item), errors);
    }

    return errors;
  }

  isBackupData(value: unknown): boolean {
    if (!isRecord(value)) return false;
    const record = value as Record<string, unknown>;
    if (!Array.isArray(record.students)) return false;
    if (!Array.isArray(record.activities)) return false;
    if (!Array.isArray(record.student_dues)) return false;
    if (!Array.isArray(record.payments)) return false;
    if (!Array.isArray(record.reversals)) return false;
    return typeof record.exported_at === 'string' && typeof record.version === 'string';
  }

  public detectIntraPayloadIssues(data: BackupData): BackupIssue[] {
    const issues: BackupIssue[] = [];
    const idSets = new Map<string, Set<string>>();

    const collectIds = <T>(collection: string, items: T[]): Set<string> => {
      const set = new Set<string>();
      for (const item of items) {
        if (isRecord(item) && isNonEmptyString(item.id)) {
          if (set.has(item.id)) {
            issues.push({ severity: 'error', category: collection, message: `Duplicate id "${item.id}" in ${collection}.` });
          } else {
            set.add(item.id);
          }
        }
      }
      return set;
    };

    idSets.set('students', collectIds('students', data.students));
    idSets.set('activities', collectIds('activities', data.activities));
    idSets.set('student_dues', collectIds('student_dues', data.student_dues));
    idSets.set('payments', collectIds('payments', data.payments));
    idSets.set('reversals', collectIds('reversals', data.reversals));

    const studentIds = idSets.get('students') ?? new Set();
    const activityIds = idSets.get('activities') ?? new Set();
    const dueIds = idSets.get('student_dues') ?? new Set();
    const paymentIds = idSets.get('payments') ?? new Set();

    for (const payment of data.payments) {
      if (isRecord(payment) && isNonEmptyString(payment.student_due_id) && !dueIds.has(payment.student_due_id)) {
        issues.push({ severity: 'error', category: 'payments', message: `Payment "${payment.id}" references missing student_due "${payment.student_due_id}".` });
      }
    }
    for (const due of data.student_dues) {
      if (isRecord(due) && isNonEmptyString(due.student_id) && !studentIds.has(due.student_id)) {
        issues.push({ severity: 'error', category: 'student_dues', message: `Due "${due.id}" references missing student "${due.student_id}".` });
      }
      if (isRecord(due) && isNonEmptyString(due.activity_id) && !activityIds.has(due.activity_id)) {
        issues.push({ severity: 'error', category: 'student_dues', message: `Due "${due.id}" references missing activity "${due.activity_id}".` });
      }
    }
    for (const rev of data.reversals) {
      if (isRecord(rev) && isNonEmptyString(rev.payment_id) && !paymentIds.has(rev.payment_id)) {
        issues.push({ severity: 'error', category: 'reversals', message: `Reversal "${rev.id}" references missing payment "${rev.payment_id}".` });
      }
    }
    return issues;
  }

  public async detectDbConflicts(data: BackupData): Promise<BackupConflict[]> {
    const conflicts: BackupConflict[] = [];
    const tables = [
      { name: 'students', ids: data.students.map((s) => s.id).filter(Boolean) as string[] },
      { name: 'collection_activities', ids: data.activities.map((a) => a.id).filter(Boolean) as string[] },
      { name: 'student_dues', ids: data.student_dues.map((d) => d.id).filter(Boolean) as string[] },
      { name: 'payments', ids: data.payments.map((p) => p.id).filter(Boolean) as string[] },
      { name: 'payment_reversals', ids: data.reversals?.map((r) => r.id).filter(Boolean) as string[] },
    ];
    for (const table of tables) {
      const { data: existingData, error } = await this.fetchAllRows<{ id: string }>(
        table.name,
        'id'
      );
      if (error) {
        conflicts.push({
          collection: table.name,
          conflictCount: 0,
          existingIds: [],
          incomingIds: table.ids,
          error: this.describeDbError(error),
        });
        continue;
      }
      const existingIds = new Set<string>();
      for (const row of existingData ?? []) {
        if (isNonEmptyString(row.id)) existingIds.add(row.id);
      }
      const incomingExisting = table.ids.filter((id) => existingIds.has(id));
      if (incomingExisting.length > 0) {
        conflicts.push({
          collection: table.name,
          conflictCount: incomingExisting.length,
          existingIds: Array.from(existingIds),
          incomingIds: table.ids,
        });
      }
    }
    return conflicts;
  }

  private describeDbError(error: unknown): string {
    if (error instanceof Error) return error.message;
    if (typeof error === 'object' && error !== null && 'message' in error) {
      return String((error as { message: unknown }).message);
    }
    return 'Database error';
  }

  private async snapshotByIds(data: BackupData): Promise<BackupSnapshot> {
    const snapshot: BackupSnapshot = {};
    const tables = [
      { table: 'students', ids: data.students.map((s) => s.id).filter(Boolean) as string[] },
      { table: 'collection_activities', ids: data.activities.map((a) => a.id).filter(Boolean) as string[] },
      { table: 'student_dues', ids: data.student_dues.map((d) => d.id).filter(Boolean) as string[] },
      { table: 'payments', ids: data.payments.map((p) => p.id).filter(Boolean) as string[] },
      { table: 'payment_reversals', ids: data.reversals?.map((r) => r.id).filter(Boolean) as string[] },
    ];
    for (const entry of tables) {
      if (entry.ids.length === 0) {
        snapshot[entry.table] = [];
        continue;
      }
      const rows: Record<string, unknown>[] = [];
      // Chunk the id list so a large backup does not exceed the request limit.
      for (let i = 0; i < entry.ids.length; i += BACKUP_PAGE_SIZE) {
        const chunk = entry.ids.slice(i, i + BACKUP_PAGE_SIZE);
        const { data: batch, error } = await supabase
          .from(entry.table)
          .select('*')
          .in('id', chunk);
        if (!error && batch) {
          rows.push(...(batch as unknown as Record<string, unknown>[]));
        }
      }
      snapshot[entry.table] = rows;
    }
    return snapshot;
  }

  /**
   * Best-effort compensation for a failed import.
   *
   * Deletes the rows inserted/updated by every applied step (in reverse
   * dependency order), then re-upserts any pre-import snapshot rows. Because
   * the service aborts before writing when conflicts exist, the snapshot is
   * normally empty and the critical action is deleting the imported rows.
   */
  private async rollback(
    snapshot: BackupSnapshot,
    steps: ImportStep[],
    failedIndex: number
  ): Promise<BackupIssue[]> {
    const issues: BackupIssue[] = [];
    const touched = steps.slice(0, failedIndex + 1);

    for (let i = touched.length - 1; i >= 0; i--) {
      const step = touched[i];

      if (step.ids.length > 0) {
        const { error: deleteError } = await supabase
          .from(step.table)
          .delete()
          .in('id', step.ids);
        if (deleteError) {
          issues.push({
            severity: 'error',
            category: step.table,
            message: `Rollback could not delete imported rows from ${step.table}: ${this.describeDbError(deleteError)}`,
          });
          continue;
        }
      }

      const before = snapshot[step.table] ?? [];
      if (before.length > 0) {
        const { error: restoreError } = await supabase
          .from(step.table)
          .upsert(before, { onConflict: 'id' });
        if (restoreError) {
          issues.push({
            severity: 'error',
            category: step.table,
            message: `Rollback could not restore pre-import rows in ${step.table}: ${this.describeDbError(restoreError)}`,
          });
        }
      }
    }

    return issues;
  }
}

export interface ImportStep {
  table: string;
  ids: string[];
  run: () => any;
}

export interface BackupSnapshot {
  [table: string]: Record<string, unknown>[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isArrayOfRecords(value: unknown): value is Record<string, unknown>[] {
  return Array.isArray(value) && value.every((item) => isRecord(item));
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isBackupMethod(value: unknown): value is Payment['payment_method'] {
  return ['cash', 'gcash', 'bank_transfer', 'other'].includes(value as string);
}

function isStudentClassification(value: unknown): value is Student['classification'] {
  return ['regular', 'irregular'].includes(value as string);
}

function validateStudent(item: Record<string, unknown>, index: number, errors: BackupIssue[]) {
  if (!isNonEmptyString(item.id)) errors.push({ severity: 'error', category: 'students', message: `students[${index}] is missing id.` });
  if (typeof item.last_name !== 'string' || item.last_name.length === 0) errors.push({ severity: 'error', category: 'students', message: `students[${index}] has invalid last_name.` });
  if (typeof item.first_name !== 'string' || item.first_name.length === 0) errors.push({ severity: 'error', category: 'students', message: `students[${index}] has invalid first_name.` });
  if (!isStudentClassification(item.classification)) errors.push({ severity: 'error', category: 'students', message: `students[${index}] has invalid classification.` });
}

function validateActivity(item: Record<string, unknown>, index: number, errors: BackupIssue[]) {
  if (!isNonEmptyString(item.id)) errors.push({ severity: 'error', category: 'activities', message: `activities[${index}] is missing id.` });
  if (typeof item.name !== 'string' || item.name.length === 0) errors.push({ severity: 'error', category: 'activities', message: `activities[${index}] has invalid name.` });
  if (!isNonNegativeInteger(item.default_amount_due)) errors.push({ severity: 'error', category: 'activities', message: `activities[${index}] has invalid default_amount_due.` });
  if (typeof item.is_active !== 'boolean') errors.push({ severity: 'warning', category: 'activities', message: `activities[${index}] is_active must be boolean.` });
}

function validateStudentDue(item: Record<string, unknown>, index: number, errors: BackupIssue[]) {
  if (!isNonEmptyString(item.id)) errors.push({ severity: 'error', category: 'student_dues', message: `student_dues[${index}] is missing id.` });
  if (!isNonEmptyString(item.student_id)) errors.push({ severity: 'error', category: 'student_dues', message: `student_dues[${index}] has invalid student_id.` });
  if (!isNonEmptyString(item.activity_id)) errors.push({ severity: 'error', category: 'student_dues', message: `student_dues[${index}] has invalid activity_id.` });
  if (!isNonNegativeInteger(item.amount_due)) errors.push({ severity: 'error', category: 'student_dues', message: `student_dues[${index}] has invalid amount_due.` });
  if (typeof item.is_exempt !== 'boolean') errors.push({ severity: 'warning', category: 'student_dues', message: `student_dues[${index}] is_exempt must be boolean.` });
}

function validatePayment(item: Record<string, unknown>, index: number, errors: BackupIssue[]) {
  if (!isNonEmptyString(item.id)) errors.push({ severity: 'error', category: 'payments', message: `payments[${index}] is missing id.` });
  if (!isNonEmptyString(item.student_due_id)) errors.push({ severity: 'error', category: 'payments', message: `payments[${index}] has invalid student_due_id.` });
  if (!isNonNegativeInteger(item.amount)) errors.push({ severity: 'error', category: 'payments', message: `payments[${index}] has invalid amount.` });
  if (!isBackupMethod(item.payment_method)) errors.push({ severity: 'error', category: 'payments', message: `payments[${index}] has invalid payment_method.` });
  if (typeof item.payment_date !== 'string' || item.payment_date.length === 0) errors.push({ severity: 'error', category: 'payments', message: `payments[${index}] has invalid payment_date.` });
  if (typeof item.is_reversed !== 'boolean') errors.push({ severity: 'warning', category: 'payments', message: `payments[${index}] is_reversed must be boolean.` });
}

function validateReversal(item: Record<string, unknown>, index: number, errors: BackupIssue[]) {
  if (!isNonEmptyString(item.id)) errors.push({ severity: 'error', category: 'reversals', message: `reversals[${index}] is missing id.` });
  if (!isNonEmptyString(item.payment_id)) errors.push({ severity: 'error', category: 'reversals', message: `reversals[${index}] has invalid payment_id.` });
  if (typeof item.reason !== 'string' || item.reason.length === 0) errors.push({ severity: 'error', category: 'reversals', message: `reversals[${index}] has invalid reason.` });
}

export const backupService = new BackupService();

export function isBackupData(value: unknown): value is BackupData {
  return new BackupService().isBackupData(value);
}
