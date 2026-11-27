import { useCallback, useEffect, useState } from 'react';
import { dashboardService } from '@/services/dashboard';
import type { DashboardStats } from '@/types';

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
      setError(err instanceof Error ? err.message : 'Failed to load dashboard data');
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
