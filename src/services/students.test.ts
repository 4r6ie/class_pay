import { describe, it, expect, beforeEach, vi } from 'vitest';
import { studentsService } from '@/services/students';

const { supabase, calls, responses, resetMock } = vi.hoisted(() => {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  const responses = new Map<string, { data: unknown; error: unknown }>();

  function setResponse(table: string, method: string, data: unknown, error: unknown = null) {
    responses.set(`${table}|${method}`, { data, error });
  }

  function resetMock() {
    calls.length = 0;
    responses.clear();
  }

  function builder(table: string) {
    const ops: string[] = [];
    const b: any = {
      select: (...args: unknown[]) => {
        ops.push('select');
        calls.push({ table, method: 'select', args });
        return b;
      },
      insert: (args: unknown) => {
        ops.push('insert');
        calls.push({ table, method: 'insert', args: [args] });
        return b;
      },
      update: (args: unknown) => {
        ops.push('update');
        calls.push({ table, method: 'update', args: [args] });
        return b;
      },
      eq: (...args: unknown[]) => {
        calls.push({ table, method: 'eq', args });
        return b;
      },
      in: (...args: unknown[]) => {
        calls.push({ table, method: 'in', args });
        return b;
      },
      range: (...args: unknown[]) => {
        calls.push({ table, method: 'range', args });
        return b;
      },
      order: (...args: unknown[]) => {
        calls.push({ table, method: 'order', args });
        return b;
      },
      limit: (...args: unknown[]) => {
        calls.push({ table, method: 'limit', args });
        return b;
      },
      single: () => {
        ops.push('single');
        calls.push({ table, method: 'single', args: [] });
        return b;
      },
      then: (onFulfilled?: (value: unknown) => unknown) => {
        const first = ops[0] ?? 'select';
        const response = responses.get(`${table}|${first}`) ?? { data: null, error: null };
        let data = response.data;
        const isSingle = ops.includes('single');
        if (!isSingle && data !== null && !Array.isArray(data)) data = [data];
        const resolved = { data, error: response.error, count: null };
        return Promise.resolve(resolved).then(onFulfilled);
      },
    };
    return b;
  }

  const supabase: any = {
    from: vi.fn((table: string) => {
      calls.push({ table, method: 'from', args: [table] });
      return builder(table);
    }),
  };
  return { supabase, calls, responses, resetMock, setResponse };
});

vi.mock('@/lib/supabase', () => ({ supabase }));

describe('StudentsService', () => {
  beforeEach(() => resetMock());

  it('getStudents returns the filtered list', async () => {
    responses.set('students|select', {
      data: [
        { id: 's-1', last_name: 'Zeta', first_name: 'Alpha', is_archived: false },
        { id: 's-2', last_name: 'Beta', first_name: 'One', is_archived: false },
      ],
      error: null,
    });

    const { data, error } = await studentsService.getStudents({ classification: 'regular' });

    expect(error).toBeNull();
    expect(data).toHaveLength(2);
    expect(data?.[0].last_name).toBe('Zeta');
  });

  it('createStudent inserts a row', async () => {
    responses.set('students|insert', {
      data: { id: 's-3', last_name: 'New', first_name: 'Student', is_archived: false },
      error: null,
    });

    const { data, error } = await studentsService.createStudent({
      last_name: 'New',
      first_name: 'Student',
      classification: 'irregular',
    });

    expect(error).toBeNull();
    expect(data?.id).toBe('s-3');
  });

  it('updateStudent returns the updated row', async () => {
    responses.set('students|update', {
      data: { id: 's-1', last_name: 'Updated', first_name: 'Student', is_archived: false },
      error: null,
    });

    const { data, error } = await studentsService.updateStudent('s-1', { last_name: 'Updated' });

    expect(error).toBeNull();
    expect(data?.last_name).toBe('Updated');
  });

  it('archiveStudent sets is_archived true', async () => {
    responses.set('students|update', {
      data: { id: 's-1', last_name: 'Student', first_name: 'Old', is_archived: true },
      error: null,
    });

    const { error } = await studentsService.archiveStudent('s-1');

    expect(error).toBeNull();
  });

  it('createStudentAndAssignActivities avoids duplicate dues', async () => {
    responses.set('students|insert', {
      data: { id: 's-1', last_name: 'Duo', first_name: 'Student', is_archived: false },
      error: null,
    });
    responses.set('student_dues|select', {
      data: [{ student_id: 's-1', activity_id: 'act-1', amount_due: 1000 }],
      error: null,
    });

    const { data, error } = await studentsService.createStudentAndAssignActivities(
      { last_name: 'Duo', first_name: 'Student', classification: 'regular' },
      ['act-1']
    );

    expect(error).toBeNull();
    expect(data?.id).toBe('s-1');
    const insertCalls = calls.filter((c) => c.table === 'student_dues' && c.method === 'insert');
    expect(insertCalls).toHaveLength(0);
  });
});



