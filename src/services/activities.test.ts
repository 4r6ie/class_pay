import { describe, it, expect, beforeEach, vi } from 'vitest';
import { activitiesService, type CreateActivityWithAssignmentData } from '@/services/activities';
import type { Student, StudentDue, CollectionActivity } from '@/types';
import type { VDueBalances, VActivityProgress } from '@/types/database';

// ── Test helpers ────────────────────────────────────────────────────────────

function makeActivity(overrides: Partial<CollectionActivity> = {}): CollectionActivity {
  return {
    id: 'act-1',
    name: 'School Supplies',
    description: null,
    default_amount_due: 1000,
    deadline: null,
    is_active: true,
    is_archived: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeStudent(overrides: Partial<Student> = {}): Student {
  return {
    id: 'student-1',
    student_number: null,
    last_name: 'Dela Cruz',
    first_name: 'Maria',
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

function makeStudentDue(overrides: Partial<StudentDue> = {}): StudentDue {
  return {
    id: 'due-1',
    student_id: 'student-1',
    activity_id: 'act-1',
    amount_due: 5000,
    is_exempt: false,
    exemption_reason: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeDueBalance(overrides: Partial<VDueBalances> = {}): VDueBalances {
  return {
    student_due_id: 'due-1',
    student_id: 'student-1',
    activity_id: 'act-1',
    amount_due: 5000,
    total_paid: 5000,
    balance: 0,
    payment_status: 'paid',
    ...overrides,
  };
}

function makeActivityProgress(overrides: Partial<VActivityProgress> = {}): VActivityProgress {
  return {
    activity_id: 'act-1',
    total_students: 1,
    total_due: 5000,
    total_collected: 5000,
    total_remaining: 0,
    paid_count: 1,
    partial_count: 0,
    unpaid_count: 0,
    exempt_count: 0,
    ...overrides,
  };
}

// ── Mock Supabase ───────────────────────────────────────────────────────────
// vitest hoists the vi.mock factory to the top of the file, so any top-level
// const referenced inside it hits the TDZ error. We use vi.hoisted to create
// the mock object + shared state BEFORE the factory runs.

const { supabase, callLog, resetMock, mockResponse } = vi.hoisted(() => {
  const callLog: Array<{ table: string; method: string; args: any[] }> = [];
  const responses = new Map<string, { data: any; error: any }>();

  function resetMock() {
    callLog.length = 0;
    responses.clear();
  }

  function mockResponse(table: string, method: string, data: any, error: any = null) {
    responses.set(table + '|' + method, { data, error });
  }

  function createBuilder(table: string): any {
    const builder: any = {
      _ops: [] as string[],
      select: () => { builder._ops.push('select'); callLog.push({ table, method: 'select', args: [] }); return builder; },
      insert: (args: any[]) => { builder._ops.push('insert'); callLog.push({ table, method: 'insert', args }); return builder; },
      update: (args: any[]) => { builder._ops.push('update'); callLog.push({ table, method: 'update', args }); return builder; },
      delete: () => { builder._ops.push('delete'); callLog.push({ table, method: 'delete', args: [] }); return builder; },
      eq: () => { builder._ops.push('eq'); callLog.push({ table, method: 'eq', args: [] }); return builder; },
      neq: () => { builder._ops.push('neq'); callLog.push({ table, method: 'neq', args: [] }); return builder; },
      in: () => { builder._ops.push('in'); callLog.push({ table, method: 'in', args: [] }); return builder; },
      order: () => { builder._ops.push('order'); callLog.push({ table, method: 'order', args: [] }); return builder; },
      limit: () => { builder._ops.push('limit'); callLog.push({ table, method: 'limit', args: [] }); return builder; },
      range: () => { builder._ops.push('range'); callLog.push({ table, method: 'range', args: [] }); return builder; },
      single: () => { builder._ops.push('single'); callLog.push({ table, method: 'single', args: [] }); return builder; },
    };
    builder.then = (onfulfilled?: (v: any) => void) => {
      const lastOp = builder._ops[builder._ops.length - 1];
      const queryMethod = builder._ops[0];
      // The mock's responses map is keyed by the query method (select / single /
      // etc.), which is what the test's mockResponse calls store. The service's
      // query chain has multiple operations, so we look up the response using the
      // last op first (which is what the test author used as the key), then fall
      // back to the query method (first op) if that fails.
      const raw = responses.get(table + '|' + lastOp) ?? responses.get(table + '|' + queryMethod) ?? responses.get(table + '|');
      const resp = raw ?? { data: null, error: null };
      const { data, error } = resp;
      const resolved = {} as any;
      if (lastOp === 'single') {
        resolved.data = data;
      } else {
        resolved.data = Array.isArray(data) ? data : [data];
      }
      resolved.error = error;
      if (onfulfilled) onfulfilled(resolved);
      return Promise.resolve(resolved);
    };
    return builder;
  }

  const supabase: any = {
    from: vi.fn((table: string) => {
      callLog.push({ table, method: 'from', args: [table] });
      return createBuilder(table);
    }),
    rpc: vi.fn(),
    callLog,
    resetMock,
    mockResponse,
  };

  return {
    supabase,
    callLog,
    resetMock,
    mockResponse,
  };
});

vi.mock('@/lib/supabase', () => ({
  supabase,
}));

// ── Test helpers ────────────────────────────────────────────────────────────

function call(table: string, method: string): any[] {
  const result = callLog.filter((c) => c.table === table && c.method === method).map((c) => c.args);
  return result;
}

function insert(table: string): any[] {
  const result = call(table, 'insert');
  return result[0] ?? [];
}
describe('ActivitiesService.createActivityWithAssignment', () => {
  beforeEach(() => resetMock());

  it('assigns dues to all active students when mode is all_active', async () => {
    const data: CreateActivityWithAssignmentData = {
      name: 'School Supplies',
      default_amount_due: 5000,
      student_assignment: { mode: 'all_active' },
    };

    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('students', 'select', [makeStudent({ id: 's-1' }), makeStudent({ id: 's-2' })]);
    mockResponse('student_dues', 'select', [
      makeStudentDue({ id: 'due-1', student_id: 's-1', activity_id: 'act-1' }),
      makeStudentDue({ id: 'due-2', student_id: 's-2', activity_id: 'act-1' }),
    ]);

    const result = await activitiesService.createActivityWithAssignment(data);

    expect(result.data).not.toBeNull();
    expect(result.data!.id).toBe('act-1');
    expect(result.data!.name).toBe('School Supplies');
    expect(result.error).toBeNull();

    expect(insert('student_dues')).toHaveLength(2);
    expect(insert('student_dues')[0].student_id).toBe('s-1');
    expect(insert('student_dues')[1].student_id).toBe('s-2');
    expect(insert('student_dues')[0].amount_due).toBe(5000);
  });

  it('assigns dues only to the selected students when mode is selected', async () => {
    const data: CreateActivityWithAssignmentData = {
      name: 'Library Fund',
      default_amount_due: 1000,
      student_assignment: { mode: 'selected', selectedStudentIds: ['s-1'] },
    };

    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('students', 'select', [makeStudent({ id: 's-1' })]);
    mockResponse('student_dues', 'select', [
      makeStudentDue({ id: 'due-1', student_id: 's-1', activity_id: 'act-1' }),
    ]);

    const result = await activitiesService.createActivityWithAssignment(data);

    expect(result.data).not.toBeNull();
    expect(result.error).toBeNull();
    expect(insert('student_dues')).toHaveLength(1);
    expect(insert('student_dues')[0].student_id).toBe('s-1');
  });

  it('creates an activity without eligible students (dues added later via syncRoster)', async () => {
    const data: CreateActivityWithAssignmentData = {
      name: 'School Supplies',
      default_amount_due: 1000,
      student_assignment: { mode: 'all_active' },
    };

    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('students', 'select', [], null);

    const result = await activitiesService.createActivityWithAssignment(data);

    expect(result.data).not.toBeNull();
    expect(result.data!.name).toBe('School Supplies');
    expect(result.data!.default_amount_due).toBe(1000);
    expect(result.error).toBeNull();
    expect(call('collection_activities', 'delete')).toHaveLength(0);
  });

  it('creates no dues when no eligible students exist', async () => {
    const data: CreateActivityWithAssignmentData = {
      name: 'School Supplies',
      default_amount_due: 1000,
      student_assignment: { mode: 'all_active' },
    };

    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('students', 'select', [], null);

    const result = await activitiesService.createActivityWithAssignment(data);

    expect(result.data).not.toBeNull();
    expect(call('student_dues', 'insert')).toHaveLength(0);
  });

  it('creates no dues when the bulk insert is rejected (unique constraint) and rolls back the activity', async () => {
    const data: CreateActivityWithAssignmentData = {
      name: 'Dup Prevention',
      default_amount_due: 500,
      student_assignment: { mode: 'all_active' },
    };

    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('students', 'select', [makeStudent({ id: 's-1' })]);
    mockResponse('student_dues', 'select', [], new Error('duplicate key violates unique constraint'));

    const result = await activitiesService.createActivityWithAssignment(data);

    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
    expect(result.error!.message).toContain('duplicate');

    expect(call('collection_activities', 'delete')).toHaveLength(1);
  });

  it('reports a service error without creating a partial activity', async () => {
    const data: CreateActivityWithAssignmentData = {
      name: 'Bad',
      default_amount_due: 100,
      student_assignment: { mode: 'all_active' },
    };

    mockResponse('collection_activities', 'single', null, new Error('validation error'));

    const result = await activitiesService.createActivityWithAssignment(data);

    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
    expect(result.error!.message).toBe('validation error');

    expect(call('collection_activities', 'delete')).toHaveLength(0);
  });
});

describe('ActivitiesService.getActivityDetail', () => {
  beforeEach(() => resetMock());

  it('returns the activity, summary, dues, and due balances', async () => {
    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('v_activity_progress', 'single', [makeActivityProgress()]);
    mockResponse('student_dues', 'select', [makeStudentDue({ id: 'due-1', student_id: 's-1' })]);
    mockResponse('v_due_balances', 'select', [makeDueBalance()]);

    const result = await activitiesService.getActivityDetail('act-1');

    expect(result.activity).not.toBeNull();
    expect(result.summary).not.toBeNull();
    expect(result.dues).toBeDefined();
    expect(result.dueBalances).toBeDefined();
    expect(result.errors).toEqual({ activity: null, summary: null, dues: null, dueBalances: null });
  });

  it('returns null activity when not found', async () => {
    mockResponse('collection_activities', 'single', null, new Error('not found'));
    mockResponse('v_activity_progress', 'single', null, new Error('not found'));
    mockResponse('student_dues', 'select', [], new Error('not found'));
    mockResponse('v_due_balances', 'select', [], new Error('not found'));

    const result = await activitiesService.getActivityDetail('nope');

    expect(result.activity).toBeNull();
    expect(result.errors.activity).toBeInstanceOf(Error);
  });
});

describe('ActivitiesService.updateStudentDue', () => {
  beforeEach(() => resetMock());

  it('updates the due amount', async () => {
    mockResponse('student_dues', 'single', makeStudentDue({ id: 'due-1', amount_due: 7500 }));

    const result = await activitiesService.updateStudentDue('due-1', { amount_due: 7500 });

    expect(result.data!.amount_due).toBe(7500);
    expect(result.error).toBeNull();

    expect(call('student_dues', 'update')).toHaveLength(1);
    expect(call('student_dues', 'update')[0]).toEqual({ amount_due: 7500 });
  });

  it('returns error when the due does not exist', async () => {
    mockResponse('student_dues', 'single', null, new Error('not found'));

    const result = await activitiesService.updateStudentDue('nope', { amount_due: 100 });

    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
  });
});

describe('ActivitiesService.updateExemption', () => {
  beforeEach(() => resetMock());

  it('marks a due as exempt with a reason', async () => {
    mockResponse('student_dues', 'single', makeStudentDue({ id: 'due-1', is_exempt: true, exemption_reason: 'Financial hardship' }));

    const result = await activitiesService.updateExemption('due-1', true, 'Financial hardship');

    expect(result.data!.is_exempt).toBe(true);
    expect(result.data!.exemption_reason).toBe('Financial hardship');
    expect(result.error).toBeNull();
  });

  it('removes an exemption when is_exempt is false', async () => {
    mockResponse('student_dues', 'single', makeStudentDue({ id: 'due-1', is_exempt: false, exemption_reason: null }));

    const result = await activitiesService.updateExemption('due-1', false, null);

    expect(result.data!.is_exempt).toBe(false);
    expect(result.data!.exemption_reason).toBeNull();
  });
});

describe('ActivitiesService.syncRoster', () => {
  beforeEach(() => resetMock());

  it('adds dues for active students missing dues for the activity', async () => {
    mockResponse('student_dues', 'order', [makeStudentDue({ id: 'due-1', student_id: 's-1', activity_id: 'act-1' })]);
    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('students', 'select', [makeStudent({ id: 's-1' }), makeStudent({ id: 's-2' })]);
    mockResponse('student_dues', 'select', [makeStudentDue({ id: 'due-2', student_id: 's-2', activity_id: 'act-1' })]);

    const result = await activitiesService.syncRoster('act-1');

    console.log('[DEBUG] insert("student_dues") =', JSON.stringify(insert('student_dues')));

    expect(result.data).toBe(1);
    expect(result.added).toHaveLength(1);
    expect(result.added![0].student_id).toBe('s-2');
    expect(result.error).toBeNull();

    expect(insert('student_dues')).toHaveLength(1);
    expect(insert('student_dues')[0].student_id).toBe('s-2');
  });

  it('adds no records when all active students already have dues', async () => {
    mockResponse('student_dues', 'select', [makeStudentDue({ id: 'due-1', student_id: 's-1', activity_id: 'act-1' })]);
    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('students', 'select', [makeStudent({ id: 's-1' })]);

    const result = await activitiesService.syncRoster('act-1');

    expect(result.data).toBe(0);
    expect(result.added).toEqual([]);
    expect(result.error).toBeNull();
  });

  it('preserves existing dues and never overwrites existing amounts', async () => {
    mockResponse('student_dues', 'select', [makeStudentDue({ id: 'due-1', student_id: 's-1', activity_id: 'act-1', amount_due: 5000 })]);
    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('students', 'select', [makeStudent({ id: 's-1' }), makeStudent({ id: 's-2' })]);
    mockResponse('student_dues', 'select', [makeStudentDue({ id: 'due-2', student_id: 's-2', activity_id: 'act-1' })]);

    const result = await activitiesService.syncRoster('act-1');

    expect(result.data).toBe(1);
    expect(result.added![0].amount_due).toBe(5000);
  });

  it('returns an error when the activity does not exist', async () => {
    mockResponse('student_dues', 'select', []);
    mockResponse('collection_activities', 'single', null, new Error('not found'));

    const result = await activitiesService.syncRoster('nope');

    expect(result.data).toBe(0);
    expect(result.error).toBeInstanceOf(Error);
  });

  it('returns an error when the dues insert fails', async () => {
    mockResponse('student_dues', 'select', []);
    mockResponse('collection_activities', 'single', makeActivity());
    mockResponse('students', 'select', [makeStudent({ id: 's-1' })]);
    mockResponse('student_dues', 'select', [], new Error('insert failed'));

    const result = await activitiesService.syncRoster('act-1');

    expect(result.data).toBe(0);
    expect(result.error).toBeInstanceOf(Error);
  });
});
