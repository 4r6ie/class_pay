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

const original = {
  id: 'student-old',
  student_number: 7,
  last_name: 'Original',
  first_name: 'Student',
  middle_name: null,
  classification: 'regular' as const,
  course_year: null,
  notes: null,
  is_archived: false,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const replacementData = {
  last_name: 'Replacement',
  first_name: 'Student',
  classification: 'regular' as const,
};

function setup(originalResponse = { data: original, error: null }) {
  (supabase.from as any).mockClear();
  resetMock();
  responses.set('students|select', originalResponse);
  responses.set('students|update', { data: { ...original, is_archived: true }, error: null });
  responses.set('students|insert', {
    data: { id: 'student-new', student_number: null, ...replacementData, is_archived: false },
    error: null,
  });
}

describe('StudentsService.replaceStudent', () => {
  beforeEach(() => setup());

  it('archives the original and creates a separate replacement student', async () => {
    const result = await studentsService.replaceStudent(original.id, replacementData);

    expect(result.error).toBeNull();
    expect(result.data?.original.id).toBe('student-old');
    expect(result.data?.replacement.id).toBe('student-new');
    expect(calls.filter((c) => c.table === 'students' && c.method === 'update')[0]?.args[0]).toEqual({
      is_archived: true,
    });
    expect(calls.filter((c) => c.table === 'students' && c.method === 'insert')).toHaveLength(1);
  });

  it('never copies or reassigns payment or due records', async () => {
    await studentsService.replaceStudent(original.id, replacementData);

    expect(calls.some((c) => c.table === 'payments')).toBe(false);
    expect(calls.some((c) => c.table === 'student_dues')).toBe(false);
  });

  it('refuses to replace an already archived student', async () => {
    setup({ data: { ...original, is_archived: true }, error: null });

    const result = await studentsService.replaceStudent(original.id, replacementData);

    expect(result.error).toBeInstanceOf(Error);
    expect(calls.some((c) => c.table === 'students' && c.method === 'insert')).toBe(false);
  });

  it('restores the original when replacement creation fails', async () => {
    responses.set('students|insert', { data: null, error: new Error('student number taken') });

    const result = await studentsService.replaceStudent(original.id, replacementData);

    expect(result.error).toBeInstanceOf(Error);
    const updates = calls.filter((c) => c.table === 'students' && c.method === 'update');
    expect(updates.length).toBeGreaterThanOrEqual(2);
    expect(updates.some((c) => (c.args[0] as any)?.is_archived === false)).toBe(true);
  });
});
