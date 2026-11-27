export function formatCurrency(amountInCentavos: number): string {
  const pesos = amountInCentavos / 100;
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
  }).format(pesos);
}

export function formatCurrencyCompact(amountInCentavos: number): string {
  const pesos = amountInCentavos / 100;
  if (pesos >= 1000000) {
    return `₱${(pesos / 1000000).toFixed(1)}M`;
  }
  if (pesos >= 1000) {
    return `₱${(pesos / 1000).toFixed(1)}K`;
  }
  return formatCurrency(amountInCentavos);
}

export function parseCurrency(input: string): number {
  const cleaned = input.replace(/[₱,\s]/g, '');
  const pesos = parseFloat(cleaned);
  if (isNaN(pesos)) return 0;
  return Math.round(pesos * 100);
}

export function formatDate(date: string | Date, options?: Intl.DateTimeFormatOptions): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options,
  }).format(d);
}

export function formatDateTime(date: string | Date): string {
  return formatDate(date, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDate(d);
}

import type { PaymentStatus } from '../types';

export function calculatePaymentStatus(amountDue: number, amountPaid: number, isExempt: boolean): PaymentStatus {
  if (isExempt) {
    return {
      status: 'exempt',
      amount_due: amountDue,
      amount_paid: amountPaid,
      remaining_balance: 0,
    };
  }

  const remaining = amountDue - amountPaid;

  if (amountPaid <= 0) {
    return {
      status: 'unpaid',
      amount_due: amountDue,
      amount_paid: 0,
      remaining_balance: amountDue,
    };
  }

  if (remaining <= 0) {
    return {
      status: 'paid',
      amount_due: amountDue,
      amount_paid: amountPaid,
      remaining_balance: 0,
    };
  }

  return {
    status: 'partial',
    amount_due: amountDue,
    amount_paid: amountPaid,
    remaining_balance: remaining,
  };
}

export function getStatusColor(status: string): string {
  switch (status) {
    case 'paid': return 'text-green-600 bg-green-100';
    case 'partial': return 'text-amber-600 bg-amber-100';
    case 'unpaid': return 'text-red-600 bg-red-100';
    case 'exempt': return 'text-gray-600 bg-gray-100';
    default: return 'text-gray-600 bg-gray-100';
  }
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case 'paid': return 'Paid';
    case 'partial': return 'Partial';
    case 'unpaid': return 'Unpaid';
    case 'exempt': return 'Exempt';
    default: return 'Unknown';
  }
}

export function generateId(): string {
  return crypto.randomUUID();
}

export function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

export function toTitleCase(str: string): string {
  return str
    .toLowerCase()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}