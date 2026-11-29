import { describe, it, expect, beforeEach, vi } from 'vitest';

/**
 * Mock Supabase builder for backup service tests.
 */
const { supabase, mockResponse, resetMock } = vi.hoisted(() => {
  const mockResponses = new Map<string, { data: unknown; error: unknown }[]>();

  function resetMock() {
    mockResponses.clear();
  }

  function mockResponse(table: string, data: unknown, error: unknown = null) {
    if (!mockResponses.has(table)) {
      mockResponses.set(table, []);
    }
    mockResponses.get(table)!.push({ data, error });
  }

  const supabase = {
    from: vi.fn((table: string) => {
      const builder: any = {
        _ops: [] as string[],
        select: (...args: unknown[]) => {
          builder._ops.push('select');
          return builder;
        },
        insert: (...args: unknown[]) => {
          builder._ops.push('insert');
          return builder;
        },
        update: (...args: unknown[]) => {
          builder._ops.push('update');
          return builder;
        },
        delete: (...args: unknown[]) => {
          builder._ops.push('delete');
          return builder;
        },
        eq: (...args: unknown[]) => {
          builder._ops.push('eq');
          return builder;
        },
        in: (...args: unknown[]) => {
          builder._ops.push('in');
          return builder;
        },
        order: (...args: unknown[]) => {
          builder._ops.push('order');
          return builder;
        },
        gte: (...args: unknown[]) => {
          builder._ops.push('gte');
          return builder;
        },
        lte: (...args: unknown[]) => {
          builder._ops.push('lte');
          return builder;
        },
        limit: (...args: unknown[]) => {
          builder._ops.push('limit');
          return builder;
        },
        single: () => {
          builder._ops.push('single');
          return builder;
        },
        upsert: (...args: unknown[]) => {
          builder._ops.push('upsert');
          return builder;
        },
        onConflict: (..._args: unknown[]) => {
          builder._ops.push('onConflict');
          return builder;
        },
        then: (onfulfilled?: (v: any) => void) => {
          const queue = mockResponses.get(table);
          const resp = queue && queue.length > 0 ? queue.shift()! : { data: [], error: null };
          const resolved = {
            data: Array.isArray(resp.data) ? resp.data : [resp.data],
            error: resp.error,
          };
          if (onfulfilled) onfulfilled(resolved);
          return Promise.resolve(resolved);
        },
      };
      return builder;
    }),
  };

  return { supabase, mockResponse, resetMock };
});

vi.mock('@/lib/supabase', () => ({
  supabase,
}));

import { backupService, type BackupData, type BackupConflict } from '@/services/backup';
import type { Student, CollectionActivity, StudentDue, Payment, PaymentReversal } from '@/types';

function makeStudent(overrides: Partial<Student> = {}): Student {
  return {
    id: 's-1',
    student_number: 1001,
    last_name: 'Dela',
    first_name: 'Cruz',
    middle_name: null,
    classification: 'regular',
    course_year: 'Grade 1',
    notes: null,
    is_archived: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeActivity(overrides: Partial<CollectionActivity> = {}): CollectionActivity {
  return {
    id: 'act-1',
    name: 'School Supplies',
    description: null,
    default_amount_due: 5000,
    deadline: null,
    is_active: true,
    is_archived: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeStudentDue(overrides: Partial<StudentDue> = {}): StudentDue {
  return {
    id: 'due-1',
    student_id: 's-1',
    activity_id: 'act-1',
    amount_due: 5000,
    is_exempt: false,
    exemption_reason: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'p-1',
    student_due_id: 'due-1',
    amount: 5000,
    payment_method: 'cash',
    reference_number: null,
    notes: null,
    payment_date: '2026-02-01',
    created_at: '2026-02-01T00:00:00.000Z',
    updated_at: '2026-02-01T00:00:00.000Z',
    is_reversed: false,
    reversed_at: null,
    reversal_reason: null,
    ...overrides,
  };
}

function makeReversal(overrides: Partial<PaymentReversal> = {}): PaymentReversal {
  return {
    id: 'rev-1',
    payment_id: 'p-1',
    reason: 'Correction',
    reversed_by: 'user-1',
    created_at: '2026-02-02T00:00:00.000Z',
    ...overrides,
  };
}

function makeBackupData(overrides: Partial<BackupData> = {}): BackupData {
  return {
    exported_at: '2026-01-01T00:00:00.000Z',
    version: '1.0',
    students: [makeStudent()],
    activities: [makeActivity()],
    student_dues: [makeStudentDue()],
    payments: [makePayment()],
    reversals: [makeReversal()],
    ...overrides,
  };
}

describe('BackupService validation', () => {
  beforeEach(() => resetMock());

  it('accepts a structurally valid backup payload', () => {
    const data = makeBackupData();
    const errors = backupService.validateBackupData(data);
    expect(errors).toHaveLength(0);
  });

  it('rejects a payload missing required fields', () => {
    const data: unknown = { exported_at: '2026-01-01', version: '1.0' };
    const errors = backupService.validateBackupData(data);
    expect(errors.some((e) => e.category === 'students')).toBe(true);
    expect(errors.some((e) => e.category === 'activities')).toBe(true);
    expect(errors.some((e) => e.category === 'student_dues')).toBe(true);
    expect(errors.some((e) => e.category === 'payments')).toBe(true);
    expect(errors.some((e) => e.category === 'reversals')).toBe(true);
  });

  it('rejects a payment with a non-integer amount', () => {
    const data = makeBackupData({ payments: [makePayment({ amount: 5000.5 })] });
    const errors = backupService.validateBackupData(data);
    expect(errors.some((e) => e.category === 'payments' && e.message.includes('amount'))).toBe(true);
  });

  it('rejects an invalid root object', () => {
    const errors = backupService.validateBackupData('not an object');
    expect(errors).toHaveLength(1);
    expect(errors[0].category).toBe('root');
  });
});

describe('BackupService duplicate and orphan detection', () => {
  beforeEach(() => resetMock());

  it('flags duplicate ids within a collection', () => {
    const data = makeBackupData({
      students: [makeStudent({ id: 's-1' }), makeStudent({ id: 's-1' })],
    });
    const issues = backupService.detectIntraPayloadIssues(data);
    expect(
      issues.some((i) => i.category === 'students' && i.message.includes('Duplicate id'))
    ).toBe(true);
  });

  it('flags orphan student_due references', () => {
    const data = makeBackupData({
      students: [makeStudent()],
      student_dues: [makeStudentDue({ student_id: 'missing-student' })],
    });
    const issues = backupService.detectIntraPayloadIssues(data);
    expect(
      issues.some((i) => i.category === 'student_dues' && i.message.includes('missing student'))
    ).toBe(true);
  });

  it('flags orphan payment references', () => {
    const data = makeBackupData({
      student_dues: [makeStudentDue()],
      payments: [makePayment({ student_due_id: 'missing-due' })],
    });
    const issues = backupService.detectIntraPayloadIssues(data);
    expect(
      issues.some((i) => i.category === 'payments' && i.message.includes('missing student_due'))
    ).toBe(true);
  });
});

describe('BackupService conflict detection', () => {
  beforeEach(() => resetMock());

  it('detects backup ids that already exist in the database', async () => {
    mockResponse('students', [{ id: 's-1' }, { id: 's-2' }]);
    mockResponse('collection_activities', []);
    mockResponse('student_dues', []);
    mockResponse('payments', []);
    mockResponse('payment_reversals', []);

    const data = makeBackupData({ students: [makeStudent({ id: 's-1' })] });
    const conflicts = await backupService.detectDbConflicts(data);

    const conflict = conflicts.find((c) => c.collection === 'students');
    expect(conflict).not.toBeUndefined();
    expect(conflict!.conflictCount).toBe(1);
  });

  it('returns empty when no conflicts exist', async () => {
    mockResponse('students', [{ id: 's-1' }]);
    mockResponse('collection_activities', []);
    mockResponse('student_dues', []);
    mockResponse('payments', []);
    mockResponse('payment_reversals', []);

    const data = makeBackupData({ students: [makeStudent({ id: 'new-s1' })] });
    const conflicts = await backupService.detectDbConflicts(data);

    expect(conflicts).toHaveLength(0);
  });
});

describe('BackupService importAll', () => {
  beforeEach(() => resetMock());

  it('imports cleanly when all steps succeed', async () => {
    // Conflict check (ids): clean database — no conflicts.
    mockResponse('students', []);
    mockResponse('collection_activities', []);
    mockResponse('student_dues', []);
    mockResponse('payments', []);
    mockResponse('payment_reversals', []);

    // Snapshot (full rows) for rollback.
    mockResponse('students', [makeStudent()]);
    mockResponse('collection_activities', [makeActivity()]);
    mockResponse('student_dues', [makeStudentDue()]);
    mockResponse('payments', [makePayment()]);
    mockResponse('payment_reversals', [makeReversal()]);

    // Upserts (success)
    mockResponse('students', null);
    mockResponse('collection_activities', null);
    mockResponse('student_dues', null);
    mockResponse('payments', null);
    mockResponse('payment_reversals', null);

    const data = makeBackupData();

    const result = await backupService.importAll(data);

    expect(result.success).toBe(true);
    expect(result.counts).toEqual({
      students: 1,
      activities: 1,
      student_dues: 1,
      payments: 1,
      reversals: 1,
    });
  });

  it('fails the import when an upsert step errors', async () => {
    // Conflict check (ids): no conflicts — fresh import.
    mockResponse('students', []);
    mockResponse('collection_activities', []);
    mockResponse('student_dues', []);
    mockResponse('payments', []);
    mockResponse('payment_reversals', []);

    // Snapshot (full rows) for rollback.
    mockResponse('students', [makeStudent()]);
    mockResponse('collection_activities', [makeActivity()]);
    mockResponse('student_dues', [makeStudentDue()]);
    mockResponse('payments', [makePayment()]);
    mockResponse('payment_reversals', [makeReversal()]);

    // Upserts: students, activities, student_dues succeed; payments fails.
    mockResponse('students', null);
    mockResponse('collection_activities', null);
    mockResponse('student_dues', null);
    mockResponse('payments', null, new Error('upsert failed on payments'));
    mockResponse('payment_reversals', null);

    const data = makeBackupData();

    const result = await backupService.importAll(data);

    expect(result.success).toBe(false);
    expect(result.error).toContain('payments');
  });
});
