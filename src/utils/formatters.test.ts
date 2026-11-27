import { describe, it, expect } from 'vitest'
import {
  formatCurrency,
  formatCurrencyCompact,
  parseCurrency,
  formatDate,
  calculatePaymentStatus,
  getStatusColor,
  getStatusLabel,
  cn,
  toTitleCase,
} from './formatters'

describe('formatters', () => {
  describe('formatCurrency', () => {
    it('formats centavos to PHP currency', () => {
      expect(formatCurrency(10000)).toBe('₱100.00')
      expect(formatCurrency(5000)).toBe('₱50.00')
      expect(formatCurrency(0)).toBe('₱0.00')
      expect(formatCurrency(1234567)).toBe('₱12,345.67')
    })

    it('handles negative values', () => {
      expect(formatCurrency(-10000)).toBe('-₱100.00')
    })
  })

  describe('formatCurrencyCompact', () => {
    it('formats large numbers compactly', () => {
      expect(formatCurrencyCompact(100000000)).toBe('₱1.0M')
      expect(formatCurrencyCompact(50000000)).toBe('₱500.0K')
      expect(formatCurrencyCompact(500000)).toBe('₱5.0K')
      expect(formatCurrencyCompact(50000)).toBe('₱500.00')
    })
  })

  describe('parseCurrency', () => {
    it('parses currency strings to centavos', () => {
      expect(parseCurrency('₱100.00')).toBe(10000)
      expect(parseCurrency('100.00')).toBe(10000)
      expect(parseCurrency('₱1,234.56')).toBe(123456)
      expect(parseCurrency('1,234.56')).toBe(123456)
    })

    it('handles invalid input', () => {
      expect(parseCurrency('abc')).toBe(0)
      expect(parseCurrency('')).toBe(0)
    })
  })

  describe('formatDate', () => {
    it('formats date strings', () => {
      const date = '2024-01-15T10:30:00Z'
      const formatted = formatDate(date)
      expect(formatted).toContain('Jan')
      expect(formatted).toContain('15')
      expect(formatted).toContain('2024')
    })

    it('formats Date objects', () => {
      const date = new Date('2024-01-15T10:30:00Z')
      const formatted = formatDate(date)
      expect(formatted).toContain('Jan')
    })
  })

  describe('calculatePaymentStatus', () => {
    it('returns unpaid for zero payments', () => {
      const status = calculatePaymentStatus(10000, 0, false)
      expect(status.status).toBe('unpaid')
      expect(status.remaining_balance).toBe(10000)
    })

    it('returns paid for full payment', () => {
      const status = calculatePaymentStatus(10000, 10000, false)
      expect(status.status).toBe('paid')
      expect(status.remaining_balance).toBe(0)
    })

    it('returns partial for partial payment', () => {
      const status = calculatePaymentStatus(10000, 5000, false)
      expect(status.status).toBe('partial')
      expect(status.remaining_balance).toBe(5000)
    })

    it('returns exempt for exempt students', () => {
      const status = calculatePaymentStatus(10000, 0, true)
      expect(status.status).toBe('exempt')
      expect(status.remaining_balance).toBe(0)
    })

    it('handles overpayment', () => {
      const status = calculatePaymentStatus(10000, 15000, false)
      expect(status.status).toBe('paid')
      expect(status.remaining_balance).toBe(0)
    })
  })

  describe('getStatusColor', () => {
    it('returns correct color classes', () => {
      expect(getStatusColor('paid')).toContain('green')
      expect(getStatusColor('partial')).toContain('amber')
      expect(getStatusColor('unpaid')).toContain('red')
      expect(getStatusColor('exempt')).toContain('gray')
    })
  })

  describe('getStatusLabel', () => {
    it('returns correct labels', () => {
      expect(getStatusLabel('paid')).toBe('Paid')
      expect(getStatusLabel('partial')).toBe('Partial')
      expect(getStatusLabel('unpaid')).toBe('Unpaid')
      expect(getStatusLabel('exempt')).toBe('Exempt')
    })
  })

  describe('cn', () => {
    it('joins class names', () => {
      expect(cn('a', 'b', 'c')).toBe('a b c')
      expect(cn('a', false && 'b', 'c')).toBe('a c')
      expect(cn('a', null, 'c')).toBe('a c')
      expect(cn('a', undefined, 'c')).toBe('a c')
    })
  })

  describe('toTitleCase', () => {
    it('converts to title case', () => {
      expect(toTitleCase('hello world')).toBe('Hello World')
      expect(toTitleCase('HELLO WORLD')).toBe('Hello World')
      expect(toTitleCase('hello')).toBe('Hello')
    })
  })
})