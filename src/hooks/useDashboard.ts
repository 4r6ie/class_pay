import { useCallback, useEffect, useState } from 'react';
import { dashboardService } from '@/services/dashboard';
import type { DashboardStats } from '@/types';

/**
 * Supabase/Postgrest errors are plain objects (`{ message, details, hint, code }`),
 * not `Error` instances. Without this the dashboard would always show the generic
 * fallback and hide the real cause (for example an RLS permission error).
 */
function getErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;

  if (typeof err === 'string' && err.trim()) return err.trim();

  if (err && typeof err === 'object') {
    const { message, details, hint, code } = err as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
      code?: unknown;
    };

    const text = [message, details, hint].find(
      (value): value is string => typeof value === 'string' && value.trim().length > 0
    );

    if (text) {
      const suffix = typeof code === 'string' && code.trim() ? ` (${code.trim()})` : '';
      return `${text.trim()}${suffix}`;
    }
  }

  return 'Failed to load dashboard data';
}

export function useDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDashboardStats = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { data, error: serviceError } = await dashboardService.getDashboardStats();
      if (serviceError) throw serviceError;
      setStats(data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardStats();
  }, [fetchDashboardStats]);

  return {
    stats,
    loading,
    error,
    refresh: fetchDashboardStats,
  };
}
