import { describe, it, expect, beforeEach, vi } from 'vitest';

/**
 * Mock Supabase builder for dashboard service tests.
 *
 * The builder is a thenable so `await query` in the service resolves with the
 * next response stored for that table (FIFO queue).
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
        select: () => {
          builder._ops.push('select');
          return builder;
        },
        eq: () => {
          builder._ops.push('eq');
          return builder;
        },
        order: () => {
          builder._ops.push('order');
          return builder;
        },
        gte: () => {
          builder._ops.push('gte');
          return builder;
        },
        lte: () => {
          builder._ops.push('lte');
          return builder;
        },
        in: () => {
          builder._ops.push('in');
          return builder;
        },
        limit: () => {
          builder._ops.push('limit');
          return builder;
        },
        single: () => {
          builder._ops.push('single');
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

import type { DashboardStats } from '@/types';
import { dashboardService, type DashboardFilters } from '@/services/dashboard';

describe('DashboardService', () => {
  beforeEach(() => resetMock());

  function activeStudents(count: number) {
    return Array.from({ length: count }, (_, i) => ({
      id: `s-${i + 1}`,
      last_name: `Last${i + 1}`,
      first_name: `First${i + 1}`,
    }));
  }

  function activeActivities(count: number) {
    return Array.from({ length: count }, (_, i) => ({
      id: `a-${i + 1}`,
      name: `Activity ${i + 1}`,
    }));
  }

  it('computes all dashboard stats from the Phase 1 views', async () => {
    const filters: DashboardFilters = {};

    mockResponse('v_student_totals', [
      {
        student_id: 's-1',
        total_due: 25000,
        total_paid: 25000,
        total_balance: 0,
        paid_count: 1,
        partial_count: 0,
        unpaid_count: 0,
        exempt_count: 0,
      },
      {
        student_id: 's-2',
        total_due: 5000,
        total_paid: 0,
        total_balance: 5000,
        paid_count: 0,
        partial_count: 0,
        unpaid_count: 1,
        exempt_count: 0,
      },
    ]);
    mockResponse('students', activeStudents(2));
    mockResponse('collection_activities', activeActivities(1));
    mockResponse('v_activity_progress', [
      {
        activity_id: 'a-1',
        total_students: 2,
        total_due: 30000,
        total_collected: 25000,
        total_remaining: 5000,
        paid_count: 1,
        partial_count: 0,
        unpaid_count: 1,
        exempt_count: 0,
        progress_percentage: 83,
      },
    ]);
    mockResponse('v_due_balances', [
      { student_id: 's-1', activity_id: 'a-1', balance: 0, amount_due: 25000, total_paid: 25000 },
      { student_id: 's-2', activity_id: 'a-1', balance: 5000, amount_due: 5000, total_paid: 0 },
    ]);
    mockResponse('payments', [
      { id: 'p-month', amount: 25000, is_reversed: false, payment_date: '2026-01-15' },
    ]);
    mockResponse('v_due_balances', [
      { student_id: 's-1', activity_id: 'a-1', balance: 5000, amount_due: 10000, total_paid: 5000 },
      { student_id: 's-2', activity_id: 'a-1', balance: 0, amount_due: 20000, total_paid: 20000 },
    ]);
    mockResponse('payments', [
      {
        id: 'p-1',
        amount: 5000,
        is_reversed: false,
        payment_date: '2026-01-15',
        student_due: {
          student: { id: 's-1', last_name: 'Dela', first_name: 'Cruz' },
          activity: { id: 'a-1', name: 'School Supplies' },
        },
      },
    ]);

    const result = await dashboardService.getDashboardStats(filters);

    expect(result.error).toBeNull();
    expect(result.data).not.toBeNull();

    const stats = result.data as DashboardStats;

    expect(stats.total_active_students).toBe(2);
    expect(stats.total_collection_activities).toBe(1);
    expect(stats.total_amount_due).toBe(30000);
    expect(stats.total_amount_collected).toBe(25000);
    expect(stats.total_remaining_balance).toBe(5000);
    expect(stats.paid_students).toBe(1);
    expect(stats.partially_paid_students).toBe(0);
    expect(stats.unpaid_students).toBe(1);
    expect(stats.exempt_students).toBe(0);
    expect(stats.recent_transactions).toHaveLength(1);
    expect(stats.monthly_payment_totals).toHaveLength(1);
    expect(stats.top_outstanding_balances).toHaveLength(1);
    expect(stats.top_outstanding_balances[0].balance).toBe(5000);
  });

  it('excludes archived students from financial totals', async () => {
    const filters: DashboardFilters = {};

    // Active student has dues; an archived student also has dues but must be excluded.
    mockResponse('v_student_totals', [
      {
        student_id: 's-1',
        total_due: 10000,
        total_paid: 5000,
        total_balance: 5000,
        paid_count: 0,
        partial_count: 1,
        unpaid_count: 0,
        exempt_count: 0,
      },
      {
        student_id: 's-3',
        total_due: 5000,
        total_paid: 0,
        total_balance: 5000,
        paid_count: 0,
        partial_count: 0,
        unpaid_count: 1,
        exempt_count: 0,
      },
    ]);
    mockResponse('students', activeStudents(1)); // only s-1 is active
    mockResponse('collection_activities', activeActivities(1));
    mockResponse('v_activity_progress', [
      {
        activity_id: 'a-1',
        total_students: 1,
        total_due: 10000,
        total_collected: 5000,
        total_remaining: 5000,
        paid_count: 0,
        partial_count: 1,
        unpaid_count: 0,
        exempt_count: 0,
        progress_percentage: 50,
      },
    ]);
    mockResponse('v_due_balances', [
      { student_id: 's-1', activity_id: 'a-1', balance: 5000, amount_due: 10000, total_paid: 5000 },
      { student_id: 's-3', activity_id: 'a-1', balance: 5000, amount_due: 5000, total_paid: 0 },
    ]);
    mockResponse('payments', [
      { month: '2026-01', collected: 5000, payment_count: 1 },
    ]);
    mockResponse('v_due_balances', [
      { student_id: 's-1', activity_id: 'a-1', balance: 5000, amount_due: 10000, total_paid: 5000 },
    ]);
    mockResponse('payments', [
      {
        id: 'p-1',
        amount: 5000,
        is_reversed: false,
        payment_date: '2026-01-15',
        student_due: {
          student: { id: 's-1', last_name: 'Dela', first_name: 'Cruz' },
          activity: { id: 'a-1', name: 'School Supplies' },
        },
      },
    ]);

    const result = await dashboardService.getDashboardStats(filters);

    expect(result.data).not.toBeNull();
    const stats = result.data as DashboardStats;

    // s-3 is archived, so its dues must not contribute to any total.
    expect(stats.total_active_students).toBe(1);
    expect(stats.total_amount_due).toBe(10000);
    expect(stats.total_amount_collected).toBe(5000);
    expect(stats.total_remaining_balance).toBe(5000);
    expect(stats.unpaid_students).toBe(0);
    expect(stats.partially_paid_students).toBe(1);
  });

  it('excludes dues from archived activities from financial totals', async () => {
    // s-1 has an active due (a-1) and a due on an archived activity (a-2).
    mockResponse('v_due_balances', [
      {
        student_id: 's-1',
        activity_id: 'a-1',
        balance: 4000,
        amount_due: 10000,
        total_paid: 6000,
        payment_status: 'partial',
      },
      {
        student_id: 's-1',
        activity_id: 'a-archived',
        balance: 7000,
        amount_due: 7000,
        total_paid: 0,
        payment_status: 'unpaid',
      },
    ]);
    mockResponse('students', activeStudents(1));
    mockResponse('collection_activities', activeActivities(1)); // only a-1 is active
    mockResponse('v_activity_progress', []);
    mockResponse('payments', []);
    mockResponse('payments', []);

    const result = await dashboardService.getDashboardStats({});
    const stats = result.data as DashboardStats;

    expect(result.error).toBeNull();
    expect(stats.total_amount_due).toBe(10000);
    expect(stats.total_amount_collected).toBe(6000);
    expect(stats.total_remaining_balance).toBe(4000);
    expect(stats.partially_paid_students).toBe(1);
    expect(stats.unpaid_students).toBe(0);
  });

  it('returns an error when a view query fails', async () => {
    mockResponse('v_due_balances', [], new Error('view unavailable'));

    const result = await dashboardService.getDashboardStats({});

    expect(result.error).toBeDefined();
    expect(result.data).toBeNull();
  });

  it('supports a date range for monthly payments', async () => {
    const filters: DashboardFilters = { dateFrom: '2026-01-01', dateTo: '2026-01-31' };

    mockResponse('v_student_totals', [
      {
        student_id: 's-1',
        total_due: 10000,
        total_paid: 5000,
        total_balance: 5000,
        paid_count: 1,
        partial_count: 0,
        unpaid_count: 1,
        exempt_count: 0,
      },
    ]);
    mockResponse('students', activeStudents(1));
    mockResponse('collection_activities', activeActivities(1));
    mockResponse('v_activity_progress', []);
    mockResponse('v_due_balances', []);
    mockResponse('payments', [
      { id: 'p-1', amount: 5000, is_reversed: false, payment_date: '2026-01-15' },
    ]);
    mockResponse('payments', []);

    const result = await dashboardService.getDashboardStats(filters);

    expect(result.data).not.toBeNull();
    expect(result.data!.monthly_payment_totals).toHaveLength(1);
    expect(result.data!.monthly_payment_totals![0].month).toBe('2026-01');
  });
});
