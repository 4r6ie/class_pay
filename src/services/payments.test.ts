import { describe, it, expect, beforeEach, vi } from 'vitest';
import { paymentsService } from '@/services/payments';

const { supabase, calls, resetMock, setResponse } = vi.hoisted(() => {
  const calls: Array<{ table: string; method: string; args: unknown[] }> = [];
  const responses = new Map<string, { data: unknown; error: unknown }>();

  function setResponse(table: string, method: string, data: unknown, error: unknown = null) {
    responses.set(`${table}|${method}`, { data, error });
  }

  function resetMock() {
    calls.length = 0;
    responses.clear();
  }

  function createBuilder(table: string): any {
    const ops: string[] = [];
    const b: any = {
      update: (args: unknown) => {
        ops.push('update');
        calls.push({ table, method: 'update', args: [args] });
        return b;
      },
      insert: (args: unknown) => {
        ops.push('insert');
        calls.push({ table, method: 'insert', args: [args] });
        return b;
      },
      eq: (...args: unknown[]) => {
        ops.push('eq');
        calls.push({ table, method: 'eq', args });
        return b;
      },
      select: (...args: unknown[]) => {
        ops.push('select');
        calls.push({ table, method: 'select', args });
        return b;
      },
      single: () => {
        ops.push('single');
        calls.push({ table, method: 'single', args: [] });
        return b;
      },
      then: (onFulfilled?: (value: unknown) => unknown) => {
        const lastOp = ops[ops.length - 1];
        const response =
          responses.get(`${table}|${lastOp}`) ??
          responses.get(`${table}|${ops[0]}`) ??
          responses.get(table) ??
          { data: null, error: null };
        const resolved = { data: response.data, error: response.error };
        if (onFulfilled) onFulfilled(resolved);
        return Promise.resolve(resolved);
      },
    };
    return b;
  }

  const fromMock = vi.fn((table: string) => {
    calls.push({ table, method: 'from', args: [table] });
    return createBuilder(table);
  });

  const supabase: any = { from: fromMock };
  return { supabase, fromMock, calls, responses, resetMock, setResponse };
});

vi.mock('@/lib/supabase', () => ({ supabase }));

function response(table: string, method: string, data: unknown, error: unknown = null) {
  setResponse(table, method, data, error);
}

describe('PaymentsService.reversePayment', () => {
  beforeEach(() => resetMock());

  it('marks the payment reversed and inserts a reversal record', async () => {
    response('payments', 'single', { id: 'pay-1', is_reversed: true, reversal_reason: 'Voided' });
    response('payment_reversals', 'single', { id: 'rev-1', payment_id: 'pay-1', reason: 'Voided' });

    const result = await paymentsService.reversePayment({
      paymentId: 'pay-1',
      reason: 'Voided',
      reversedBy: 'user-1',
    });

    expect(result.error).toBeNull();
    expect(result.data).toEqual({
      payment: { id: 'pay-1', is_reversed: true, reversal_reason: 'Voided' },
      reversal: { id: 'rev-1', payment_id: 'pay-1', reason: 'Voided' },
    });
    expect(calls.some((c) => c.table === 'payments' && c.method === 'update')).toBe(true);
    expect(calls.some((c) => c.table === 'payment_reversals' && c.method === 'insert')).toBe(true);
    expect(
      calls.some(
        (c) => c.table === 'payments' && c.method === 'update' && (c.args[0] as any)?.is_reversed === true
      )
    ).toBe(true);
  });

  it('returns the update error without inserting a reversal record', async () => {
    response('payments', 'single', null, new Error('not found'));

    const result = await paymentsService.reversePayment({
      paymentId: 'pay-1',
      reason: 'Voided',
      reversedBy: 'user-1',
    });

    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
    expect(calls.some((c) => c.table === 'payment_reversals' && c.method === 'insert')).toBe(false);
  });

  it('rolls back the payment update when the reversal insert fails', async () => {
    response('payments', 'single', { id: 'pay-1', is_reversed: true, reversal_reason: 'Voided' });
    response('payment_reversals', 'single', null, new Error('insert failed'));

    const result = await paymentsService.reversePayment({
      paymentId: 'pay-1',
      reason: 'Voided',
      reversedBy: 'user-1',
    });

    expect(result.error).toBeInstanceOf(Error);
    const updates = calls.filter((c) => c.table === 'payments' && c.method === 'update');
    expect(updates.length).toBeGreaterThanOrEqual(2);
    const rollback = updates[updates.length - 1] as any;
    expect(rollback.args[0]).toMatchObject({
      is_reversed: false,
      reversed_at: null,
      reversal_reason: null,
    });
  });
});
