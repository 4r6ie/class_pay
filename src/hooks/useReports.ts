import { useState, useCallback } from 'react';
import { reportsService } from '@/services/reports';
import type { ReportData, SummaryReport } from '@/services/reports';

export function useReports() {
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [summary, setSummary] = useState<SummaryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReportData = useCallback(async (filters: any) => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await reportsService.getReportData(filters);
      if (error) throw error;
      setReportData(data);
      setSummary(reportsService.generateSummaryReport(data));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch report data');
    } finally {
      setLoading(false);
    }
  }, []);

  const exportCSV = useCallback((data: any[], filename: string) => {
    reportsService.exportToCSV(data, filename);
  }, []);

  return {
    reportData,
    summary,
    loading,
    error,
    fetchReportData,
    exportCSV,
  };
}