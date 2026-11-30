import { describe, it, expect, beforeEach, vi } from 'vitest';
import { paymentsService } from '@/services/payments';

const { supabase, rpcMock, fromMock } = vi.hoisted(() => {
  const rpcMock = vi.fn();
  const fromMock = vi.fn();
  const supabase: any = { rpc: rpcMock, from: fromMock };
  return { supabase, rpcMock, fromMock };
});

vi.mock('@/lib/supabase', () => ({ supabase }));

describe('PaymentsService.reversePayment', () => {
  beforeEach(() => {
    rpcMock.mockReset();
    fromMock.mockReset();
  });

  it('reverses through the atomic RPC exactly once with the reason', async () => {
    const rpcResult = {
      payment: { id: 'pay-1', is_reversed: true, reversal_reason: 'Voided' },
      reversal: { id: 'rev-1', payment_id: 'pay-1', reason: 'Voided' },
    };
    rpcMock.mockResolvedValue({ data: rpcResult, error: null });

    const result = await paymentsService.reversePayment({
      paymentId: 'pay-1',
      reason: 'Voided',
      reversedBy: 'user-1',
    });

    expect(rpcMock).toHaveBeenCalledTimes(1);
    expect(rpcMock).toHaveBeenCalledWith('reverse_payment', {
      p_payment_id: 'pay-1',
      p_reason: 'Voided',
    });
    expect(fromMock).not.toHaveBeenCalled();
    expect(result.error).toBeNull();
    expect(result.data).toEqual(rpcResult);
  });

  it('returns the RPC error without any client-side table writes', async () => {
    const rpcError = { message: 'Only an administrator can reverse payments', code: '42501' };
    rpcMock.mockResolvedValue({ data: null, error: rpcError });

    const result = await paymentsService.reversePayment({
      paymentId: 'pay-1',
      reason: 'Voided',
      reversedBy: 'user-1',
    });

    expect(result.data).toBeNull();
    expect(result.error).toBe(rpcError);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('surfaces a duplicate-reversal error from the RPC', async () => {
    const duplicateError = { message: 'Payment not found or already reversed', code: 'P0002' };
    rpcMock.mockResolvedValue({ data: null, error: duplicateError });

    const result = await paymentsService.reversePayment({
      paymentId: 'pay-1',
      reason: 'Voided again',
      reversedBy: 'user-1',
    });

    expect(result.error).toBe(duplicateError);
    expect(fromMock).not.toHaveBeenCalled();
  });
});
