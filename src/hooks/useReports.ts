import { useCallback, useState } from 'react';
import {
  reportsService,
  type ReportData,
  type ReportFilters,
  type SummaryReport,
} from '@/services/reports';

export function useReports() {
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [summary, setSummary] = useState<SummaryReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReportData = useCallback(async (filters: ReportFilters) => {
    setLoading(true);
    setError(null);

    try {
      const { data, error: serviceError } = await reportsService.getReportData(filters);
      if (serviceError) throw serviceError;
      if (data) {
        setReportData(data);
        setSummary(reportsService.generateSummaryReport(data));
      } else {
        setReportData(null);
        setSummary(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch report data');
      setReportData(null);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const exportCSV = useCallback(
    (data: Array<Record<string, unknown>>, filename: string) => {
      reportsService.exportToCSV(data, filename);
    },
    []
  );

  return {
    reportData,
    summary,
    loading,
    error,
    fetchReportData,
    exportCSV,
  };
}
