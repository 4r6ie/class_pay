import { useCallback, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import {
  studentsService,
  type CreateStudentData,
  type StudentFilters,
  type StudentStats,
  type UpdateStudentData,
} from '@/services/students';
import type { Student, StudentClassification, CollectionActivity, SortField, StudentClassificationFilter, StudentArchiveFilter } from '@/types';

interface UseStudentsResult {
  students: Student[];
  loading: boolean;
  error: string | null;
  activeLoading: boolean;
  activeError: string | null;
  activeActivities: CollectionActivity[];
  page: number;
  pageSize: number;
  totalRecords: number;
  totalPages: number;
  searchQuery: string;
  stats: StudentStats | null;
  statsLoading: boolean;
  statsError: string | null;
  classificationFilter: StudentClassificationFilter;
  isArchivedFilter: StudentArchiveFilter;
  sortField: SortField;
  sortDirection: 'asc' | 'desc';
  setSearchQuery: Dispatch<SetStateAction<string>>;
  setClassificationFilter: Dispatch<SetStateAction<StudentClassificationFilter>>;
  setIsArchivedFilter: Dispatch<SetStateAction<StudentArchiveFilter>>;
  setSortField: Dispatch<SetStateAction<SortField>>;
  setSortDirection: Dispatch<SetStateAction<'asc' | 'desc'>>;
  fetchStudents: (page?: number) => Promise<void>;
  refresh: () => Promise<void>;
  setPage: (page: number) => void;
  fetchActiveActivities: () => Promise<void>;
  fetchStats: () => Promise<void>;
  createStudent: (data: CreateStudentData) => Promise<{ data: Student | null; error: Error | null }>;
  updateStudent: (id: string, updates: UpdateStudentData) => Promise<{ data: Student | null; error: Error | null }>;
  archiveStudent: (id: string) => Promise<{ error: Error | null }>;
  restoreStudent: (id: string) => Promise<{ data: Student | null; error: Error | null }>;
  deleteStudent: (id: string) => Promise<{ error: Error | null }>;
  recordBulkImport: (
    rows: BulkImportRow[],
    activityIds?: string[],
    assignToActivities?: boolean
  ) => Promise<{ success: number; failed: number; errors: string[] }>;
}

export function useStudents(): UseStudentsResult {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeLoading, setActiveLoading] = useState(false);
  const [activeError, setActiveError] = useState<string | null>(null);
  const [activeActivities, setActiveActivities] = useState<CollectionActivity[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [totalRecords, setTotalRecords] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [stats, setStats] = useState<StudentStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [classificationFilter, setClassificationFilter] = useState<StudentClassificationFilter>('all');
  const [isArchivedFilter, setIsArchivedFilter] = useState<StudentArchiveFilter>('all');
  const [sortField, setSortField] = useState<SortField>('last_name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Debounce keystrokes so every character does not trigger a network query.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const normalizedFilters = useMemo<StudentFilters>(() => {
    return {
      classification: classificationFilter === 'all' ? undefined : classificationFilter,
      isArchived: isArchivedFilter === 'all' ? undefined : isArchivedFilter === 'active' ? false : true,
      search: debouncedSearch.trim() || undefined,
    };
  }, [classificationFilter, isArchivedFilter, debouncedSearch]);

  const normalizedSort = useMemo<{ field: SortField; direction: 'asc' | 'desc' } | undefined>(() => {
    return { field: sortField, direction: sortDirection };
  }, [sortField, sortDirection]);

  const fetchStudents = useCallback(
    async (pageToFetch = 1) => {
      setLoading(true);
      setError(null);
      try {
        const { data, count, error: serviceError } = await studentsService.getStudentsPaginated(
          normalizedFilters,
          { page: pageToFetch, pageSize },
          normalizedSort
        );
        if (serviceError) throw serviceError;
        setStudents(data || []);
        setTotalRecords(count || 0);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch students');
      } finally {
        setLoading(false);
      }
    },
    [normalizedFilters, normalizedSort, pageSize]
  );

  const fetchStats = useCallback(async () => {
    setStatsLoading(true);
    setStatsError(null);
    try {
      const { data, error: serviceError } = await studentsService.getStudentStats();
      if (serviceError) throw serviceError;
      setStats(data);
    } catch (err) {
      setStatsError(err instanceof Error ? err.message : 'Failed to load student statistics');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  // A new filter or search always starts from the first page. Without this a
  // user could be on page 5, narrow the roster, and see an empty page.
  useEffect(() => {
    setPage(1);
  }, [normalizedFilters]);

  // Refetch whenever the page, filters, sort, or debounced search changes.
  useEffect(() => {
    void fetchStudents(page);
  }, [fetchStudents, page]);

  useEffect(() => {
    void fetchStats();
  }, [fetchStats]);

  const refresh = useCallback(async () => {
    await Promise.all([fetchStudents(page), fetchStats()]);
  }, [page, fetchStudents, fetchStats]);

  const setPageSafe = useCallback(
    (next: number) => {
      const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
      setPage(Math.max(1, Math.min(next, totalPages)));
    },
    [totalRecords, pageSize]
  );

  const fetchActiveActivities = useCallback(async () => {
    setActiveLoading(true);
    setActiveError(null);
    try {
      const { data, error: serviceError } = await studentsService.getActiveActivities();
      if (serviceError) throw serviceError;
      setActiveActivities(data || []);
    } catch (err) {
      setActiveError(err instanceof Error ? err.message : 'Failed to load activities');
    } finally {
      setActiveLoading(false);
    }
  }, []);

  const createStudent = useCallback(
    async (data: CreateStudentData) => {
      setError(null);
      try {
        const { data: newStudent, error: serviceError } = await studentsService.createStudent(data);
        if (serviceError) throw serviceError;
        if (newStudent) setStudents((prev) => [newStudent, ...prev]);
        return { data: newStudent, error: null };
      } catch (err) {
        const normalized = err instanceof Error ? err : new Error('Failed to create student');
        setError(normalized.message);
        return { data: null, error: normalized };
      }
    },
    []
  );

  const updateStudent = useCallback(
    async (id: string, updates: UpdateStudentData) => {
      setError(null);
      try {
        const { data, error: serviceError } = await studentsService.updateStudent(id, updates);
        if (serviceError) throw serviceError;
        if (data) {
          setStudents((prev) => prev.map((s) => (s.id === id ? data : s)));
        }
        return { data, error: null };
      } catch (err) {
        const normalized = err instanceof Error ? err : new Error('Failed to update student');
        setError(normalized.message);
        return { data: null, error: normalized };
      }
    },
    []
  );

  const archiveStudent = useCallback(
    async (id: string) => {
      setError(null);
      try {
        const { error: serviceError } = await studentsService.archiveStudent(id);
        if (serviceError) throw serviceError;
        setStudents((prev) => prev.map((s) => (s.id === id ? { ...s, is_archived: true } : s)));
        return { error: null };
      } catch (err) {
        const normalized = err instanceof Error ? err : new Error('Failed to archive student');
        setError(normalized.message);
        return { error: normalized };
      }
    },
    []
  );

  const restoreStudent = useCallback(
    async (id: string) => {
      setError(null);
      try {
        const { data, error: serviceError } = await studentsService.restoreStudent(id);
        if (serviceError) throw serviceError;
        if (data) {
          setStudents((prev) => prev.map((s) => (s.id === id ? data : s)));
        }
        return { data, error: null };
      } catch (err) {
        const normalized = err instanceof Error ? err : new Error('Failed to restore student');
        setError(normalized.message);
        return { data: null, error: normalized };
      }
    },
    []
  );

  const deleteStudent = useCallback(
    async (id: string) => {
      setError(null);
      try {
        const { error: serviceError } = await studentsService.deleteStudent(id);
        if (serviceError) throw serviceError;
        setStudents((prev) => prev.filter((s) => s.id !== id));
        return { error: null };
      } catch (err) {
        const normalized = err instanceof Error ? err : new Error('Failed to delete student');
        setError(normalized.message);
        return { error: normalized };
      }
    },
    []
  );

  const recordBulkImport = useCallback(
    async (rows: BulkImportRow[], activityIds: string[] = [], assignToActivities = true) => {
      setError(null);
      const invalidRows: { row: BulkImportRow; errors: string[] }[] = [];
      const errors: string[] = [];
      let success = 0;

      for (const row of rows) {
        const rowErrors = validateBulkRow(row);
        if (rowErrors.length > 0) {
          invalidRows.push({ row, errors: rowErrors });
          errors.push(...rowErrors);
          continue;
        }

        const payload = {
          last_name: row.last_name.trim(),
          first_name: row.first_name.trim(),
          middle_name: row.middle_name.trim() || null,
          student_number: row.student_number.trim() ? Number(row.student_number) : null,
          classification: row.classification,
          course_year: row.course_year.trim() || null,
          notes: row.notes.trim() || null,
        };

        try {
          // One write path per row. Previously this called createStudent and
          // then createStudentAndAssignActivities, which created every student
          // twice (and usually failed on the unique student number).
          const { error: serviceError } =
            assignToActivities && activityIds.length > 0
              ? await studentsService.createStudentAndAssignActivities(payload, activityIds)
              : await studentsService.createStudent(payload);

          if (serviceError) {
            errors.push(serviceError.message);
            invalidRows.push({ row, errors: [serviceError.message] });
            continue;
          }

          success += 1;
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Unknown error';
          errors.push(message);
          invalidRows.push({ row, errors: [message] });
        }
      }

      setError(errors.length > 0 ? errors[0] : null);
      return { success, failed: invalidRows.length, errors: invalidRows.map((r) => r.errors[0] ?? '') };
    },
    []
  );

  return {
    students,
    loading,
    error,
    activeLoading,
    activeError,
    activeActivities,
    page,
    pageSize,
    totalRecords,
    totalPages: Math.max(1, Math.ceil(totalRecords / pageSize)),
    searchQuery,
    stats,
    statsLoading,
    statsError,
    classificationFilter,
    isArchivedFilter,
    sortField,
    sortDirection,
    setSearchQuery,
    setClassificationFilter,
    setIsArchivedFilter,
    setSortField,
    setSortDirection,
    fetchStudents,
    refresh,
    setPage: setPageSafe,
    fetchActiveActivities,
    fetchStats,
    createStudent,
    updateStudent,
    archiveStudent,
    restoreStudent,
    deleteStudent,
    recordBulkImport,
  };
}

// ── Bulk import helpers ────────────────────────────────────────────

export interface BulkImportRow {
  last_name: string;
  first_name: string;
  middle_name: string;
  student_number: string;
  classification: StudentClassification;
  course_year: string;
  notes: string;
}

export function validateBulkRow(row: BulkImportRow): string[] {
  const errors: string[] = [];
  if (!row.last_name.trim()) errors.push('Last name is required');
  if (!row.first_name.trim()) errors.push('First name is required');
  return errors;
}
