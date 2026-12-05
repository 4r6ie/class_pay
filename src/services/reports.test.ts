import { describe, it, expect, beforeEach, vi } from 'vitest';

/**
 * Mock Supabase builder for reports service tests.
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
        single: () => {
          builder._ops.push('single');
          return builder;
        },
        then: (onfulfilled?: (v: any) => void) => {
          const queue = mockResponses.get(table);
          const resp = queue && queue.length > 0 ? queue.shift()! : { data: [], error: null };
          const data = resp.data as Record<string, unknown> | null;
          console.log('MOCK->', table, 'ops:', builder._ops, 'queue_left:', queue ? queue.length : 'n/a', 'resp:', data && 'id' in data ? 'has-id' : data);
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

import { reportsService, type ReportFilters } from '@/services/reports';
import type { Student, CollectionActivity, StudentDueWithRelations, PaymentWithRelations } from '@/types';

describe('ReportsService', () => {
  beforeEach(() => resetMock());

  const studentA: Student = {
    id: 's-a',
    student_number: 1001,
    last_name: 'Dela Cruz',
    first_name: 'Maria',
    middle_name: null,
    classification: 'regular',
    course_year: 'Grade 1',
    notes: null,
    is_archived: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };

  const studentB: Student = {
    id: 's-b',
    student_number: 1002,
    last_name: 'Reyes',
    first_name: 'Juan',
    middle_name: null,
    classification: 'irregular',
    course_year: 'Grade 2',
    notes: null,
    is_archived: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };

  const activitySchool: CollectionActivity = {
    id: 'act-school',
    name: 'School Supplies',
    description: null,
    default_amount_due: 10000,
    deadline: null,
    is_active: true,
    is_archived: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };

  const activityLibrary: CollectionActivity = {
    id: 'act-lib',
    name: 'Library Fund',
    description: null,
    default_amount_due: 5000,
    deadline: null,
    is_active: true,
    is_archived: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  };

  const dueA: StudentDueWithRelations = {
    id: 'due-a',
    student_id: 's-a',
    activity_id: 'act-school',
    amount_due: 10000,
    is_exempt: false,
    exemption_reason: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    student: studentA,
    activity: activitySchool,
  };

  const dueB: StudentDueWithRelations = {
    id: 'due-b',
    student_id: 's-b',
    activity_id: 'act-school',
    amount_due: 5000,
    is_exempt: false,
    exemption_reason: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    student: studentB,
    activity: activitySchool,
  };

  const dueC: StudentDueWithRelations = {
    id: 'due-c',
    student_id: 's-a',
    activity_id: 'act-lib',
    amount_due: 5000,
    is_exempt: true,
    exemption_reason: 'Scholarship',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    student: studentA,
    activity: activityLibrary,
  };

  const paymentP1: PaymentWithRelations = {
    id: 'p-1',
    student_due_id: 'due-a',
    amount: 4000,
    payment_method: 'cash',
    reference_number: null,
    notes: null,
    payment_date: '2026-02-01',
    created_at: '2026-02-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    is_reversed: false,
    reversed_at: null,
    reversal_reason: null,
    student_due: dueA,
  };

  const paymentP2: PaymentWithRelations = {
    id: 'p-2',
    student_due_id: 'due-b',
    amount: 5000,
    payment_method: 'gcash',
    reference_number: null,
    notes: null,
    payment_date: '2026-02-02',
    created_at: '2026-02-02T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    is_reversed: false,
    reversed_at: null,
    reversal_reason: null,
    student_due: dueB,
  };

  it('returns unmodified data when no filters are set', async () => {
    const filters: ReportFilters = { dateFrom: '2026-01-01', dateTo: '2026-12-31' };

    mockResponse('students', [studentA, studentB]);
    mockResponse('collection_activities', [activitySchool, activityLibrary]);
    mockResponse('student_dues', [dueA, dueB, dueC]);
    mockResponse('payments', [paymentP1, paymentP2]);

    const result = await reportsService.getReportData(filters);

    expect(result.error).toBeNull();
    expect(result.data).not.toBeNull();
    expect(result.data!.students).toEqual([studentA, studentB]);
    expect(result.data!.activities).toEqual([activitySchool, activityLibrary]);
    expect(result.data!.student_dues).toEqual([dueA, dueB, dueC]);
    expect(result.data!.payments).toEqual([paymentP1, paymentP2]);
  });

  it('accepts full ISO timestamp filters without dropping or corrupting dates', async () => {
    const filters: ReportFilters = {
      dateFrom: '2026-02-01T00:00:00.000Z',
      dateTo: '2026-02-01T23:59:59.999Z',
    };

    mockResponse('students', [studentA, studentB]);
    mockResponse('collection_activities', [activitySchool, activityLibrary]);
    mockResponse('student_dues', [dueA, dueB, dueC]);
    mockResponse('payments', [paymentP1, paymentP2]);

    const result = await reportsService.getReportData(filters);

    // p1 is dated 2026-02-01; p2 is dated 2026-02-02.
    expect(result.error).toBeNull();
    expect(result.data!.payments).toEqual([paymentP1]);
  });

  it('applies activity, student, and date filters', async () => {
    const filters: ReportFilters = {
      dateFrom: '2026-02-01',
      dateTo: '2026-12-31',
      activityId: 'act-school',
      studentId: 's-a',
      classificationFilter: 'regular',
    };

    mockResponse('students', [studentA]);
    mockResponse('collection_activities', [activitySchool]);
    mockResponse('student_dues', [dueA]);
    mockResponse('payments', [paymentP1]);

    const result = await reportsService.getReportData(filters);

    expect(result.data!.activities).toEqual([activitySchool]);
    expect(result.data!.student_dues).toEqual([dueA]);
    expect(result.data!.payments).toEqual([paymentP1]);
  });

  it('applies the paymentMethod filter to payments', async () => {
    const filters: ReportFilters = {
      dateFrom: '2026-02-01',
      dateTo: '2026-12-31',
      paymentMethod: 'gcash',
    };

    mockResponse('students', [studentA, studentB]);
    mockResponse('collection_activities', [activitySchool, activityLibrary]);
    mockResponse('student_dues', [dueA, dueB, dueC]);
    mockResponse('payments', [paymentP2]);

    const result = await reportsService.getReportData(filters);

    expect(result.data!.payments).toEqual([paymentP2]);
  });

  it('applies the paymentStatus filter by parent due status', async () => {
    const filters: ReportFilters = {
      dateFrom: '2026-02-01',
      dateTo: '2026-12-31',
      paymentStatus: 'paid',
    };

    mockResponse('students', [studentA, studentB]);
    mockResponse('collection_activities', [activitySchool, activityLibrary]);
    mockResponse('student_dues', [dueA, dueB, dueC]);
    mockResponse('payments', [paymentP1, paymentP2]);

    const result = await reportsService.getReportData(filters);
    console.log('DEBUG-paymentStatus-paid', JSON.stringify(result.data?.payments));

    // due-a is partial (4000/10000), due-b is paid (5000/5000), due-c is exempt.
    // paymentStatus='paid' keeps only payments whose due is paid.
    expect(result.data!.payments).toEqual([paymentP2]);
  });

  it('applies paymentStatus=partial to partial payments only', async () => {
    const filters: ReportFilters = {
      dateFrom: '2026-02-01',
      dateTo: '2026-12-31',
      paymentStatus: 'partial',
    };

    mockResponse('students', [studentA, studentB]);
    mockResponse('collection_activities', [activitySchool, activityLibrary]);
    mockResponse('student_dues', [dueA, dueB, dueC]);
    mockResponse('payments', [paymentP1, paymentP2]);

    const result = await reportsService.getReportData(filters);

    expect(result.data!.payments).toEqual([paymentP1]);
  });

  it('generates a summary report consistent with the filtered data', async () => {
    const filters: ReportFilters = {
      dateFrom: '2026-02-01',
      dateTo: '2026-12-31',
      paymentStatus: 'all',
    };

    mockResponse('students', [studentA, studentB]);
    mockResponse('collection_activities', [activitySchool, activityLibrary]);
    mockResponse('student_dues', [dueA, dueB, dueC]);
    mockResponse('payments', [paymentP1, paymentP2]);

    const result = await reportsService.getReportData(filters);
    const summary = reportsService.generateSummaryReport(result.data!);

    // expected = due-a (10000) + due-b (5000); exempt due-c is not counted
    // collected = 4000 (due-a) + 5000 (due-b) + 0 (due-c)
    expect(summary.totalExpected).toBe(15000);
    expect(summary.totalCollected).toBe(9000);
    expect(summary.totalOutstanding).toBe(6000);
    expect(summary.fullyPaid).toBe(1);
    expect(summary.partiallyPaid).toBe(1);
    expect(summary.unpaid).toBe(0);
    expect(summary.exempt).toBe(1);
  });

  it('returns an error when a query fails', async () => {
    mockResponse('payments', [], new Error('query failed'));

    const filters: ReportFilters = { dateFrom: '2026-01-01', dateTo: '2026-12-31' };

    const result = await reportsService.getReportData(filters);

    expect(result.error).toBeDefined();
    expect(result.data).toBeNull();
  });
});
