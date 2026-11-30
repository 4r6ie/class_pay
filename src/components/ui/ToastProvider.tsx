import { ToastProvider } from './Toast';
import type { ReactNode } from 'react';

/**
 * App-level Toast provider wrapper.
 *
 * Wraps the application with the toast notification system. All pages use
 * `useToast()` to display success/error/warning/info messages instead of
 * `alert()` or `confirm()` browser dialogs.
 *
 * Usage in a page:
 *   const { showToast } = useToast();
 *   showToast('Payment recorded', 'success');
 *   showToast('Failed to save', 'error');
 */

export function ToastApp({ children }: { children: ReactNode }) {
  return <ToastProvider>{children}</ToastProvider>;
}
