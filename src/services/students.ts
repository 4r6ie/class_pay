import { supabase } from '@/lib/supabase';
import type { Student, StudentDue, CollectionActivity, SortField } from '@/types';

export interface StudentFilters {
  classification?: 'regular' | 'irregular';
  isArchived?: boolean;
  /** Free-text search across name fields and student number. */
  search?: string;
}

export interface StudentStats {
  total: number;
  active: number;
  archived: number;
}

export interface CreateStudentData {
  student_number?: number | null;
  last_name: string;
  first_name: string;
  middle_name?: string | null;
  classification: 'regular' | 'irregular';
  course_year?: string | null;
  notes?: string | null;
}

export interface UpdateStudentData {
  student_number?: number | null;
  last_name?: string;
  first_name?: string;
  middle_name?: string | null;
  course_year?: string | null;
  notes?: string | null;
  classification?: 'regular' | 'irregular';
  is_archived?: boolean;
}

export class StudentsService {
  async getStudents(filters: StudentFilters = {}) {
    let query = supabase.from('students').select('*');

    query = this.applyFilters(query, filters);

    query = query.order('last_name', { ascending: true }).limit(50);

    const { data, error } = await query;
    return { data: (data || []) as Student[], error };
  }

  async getStudentsPaginated(
    filters: StudentFilters = {},
    pagination: { page: number; pageSize: number },
    sort?: { field: SortField; direction: 'asc' | 'desc' }
  ) {
    const { page, pageSize } = pagination;
    const offset = (page - 1) * pageSize;

    // `head: true` makes PostgREST return only a count and no rows. The
    // paginated list needs the rows, so request them normally.
    let query = supabase
      .from('students')
      .select('*', { count: 'exact' })
      .range(offset, offset + pageSize - 1);

    query = this.applyFilters(query, filters);

    const sortField = sort?.field ?? 'last_name';
    const sortDirection = sort?.direction ?? 'asc';
    query = query.order(sortField, { ascending: sortDirection === 'asc' });

    const { data, error, count } = await query;
    return { data: (data || []) as Student[], count: count || 0, error };
  }

  /**
   * Full filtered roster for CSV export. Kept separate from the paginated
   * query so an export never silently contains only the current page.
   */
  async getStudentsForExport(
    filters: StudentFilters = {},
    sort?: { field: SortField; direction: 'asc' | 'desc' }
  ) {
    let query = supabase.from('students').select('*');
    query = this.applyFilters(query, filters);
    query = query
      .order(sort?.field ?? 'last_name', { ascending: (sort?.direction ?? 'asc') === 'asc' })
      .limit(5000);

    const { data, error } = await query;
    return { data: (data || []) as Student[], error };
  }

  /**
   * Server-side search/filter shared by the list and paginated queries.
   *
   * The search term is sanitised before it is interpolated into a PostgREST
   * `or` filter: commas and parentheses are the filter separators, and `%` is
   * a wildcard, so they are removed rather than treated as syntax.
   */
  private applyFilters<T extends { eq: (column: string, value: unknown) => T; or: (filter: string) => T }>(
    query: T,
    filters: StudentFilters
  ): T {
    if (filters.classification) {
      query = query.eq('classification', filters.classification);
    }

    if (filters.isArchived !== undefined) {
      query = query.eq('is_archived', filters.isArchived);
    }

    const search = (filters.search ?? '').trim().replace(/[,()%\\]/g, '');
    if (search) {
      const escaped = search.replace(/"/g, '');
      const conditions = [
        `last_name.ilike.%${escaped}%`,
        `first_name.ilike.%${escaped}%`,
        `middle_name.ilike.%${escaped}%`,
      ];
      if (/^\d+$/.test(escaped)) {
        conditions.push(`student_number.eq.${Number(escaped)}`);
      }
      query = query.or(conditions.join(','));
    }

    return query;
  }

  /**
   * Roster counts for the dashboard cards. Uses HEAD count queries so no row
   * payload is transferred.
   */
  async getStudentStats(): Promise<{ data: StudentStats | null; error: Error | null }> {
    const countQuery = (archived?: boolean) => {
      let query = supabase.from('students').select('id', { count: 'exact', head: true });
      if (archived !== undefined) query = query.eq('is_archived', archived);
      return query;
    };

    const [totalResult, activeResult, archivedResult] = await Promise.all([
      countQuery(),
      countQuery(false),
      countQuery(true),
    ]);

    const error = totalResult.error || activeResult.error || archivedResult.error;
    if (error) return { data: null, error };

    return {
      data: {
        total: totalResult.count || 0,
        active: activeResult.count || 0,
        archived: archivedResult.count || 0,
      },
      error: null,
    };
  }

  async getStudent(id: string) {
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .eq('id', id)
      .single();
    return { data: data as Student | null, error };
  }

  async createStudent(data: CreateStudentData) {
    const { data: newStudent, error } = await supabase
      .from('students')
      .insert(data)
      .select()
      .single();
    return { data: newStudent as Student | null, error };
  }

  async updateStudent(id: string, updates: UpdateStudentData) {
    const { data, error } = await supabase
      .from('students')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    return { data: data as Student | null, error };
  }

  async archiveStudent(id: string) {
    const { data, error } = await supabase
      .from('students')
      .update({ is_archived: true })
      .eq('id', id)
      .select()
      .single();
    return { data: data as Student | null, error };
  }

  async deleteStudent(id: string) {
    const { error } = await supabase.from('students').delete().eq('id', id);
    return { error };
  }

  async getActiveActivities() {
    const { data, error } = await supabase
      .from('collection_activities')
      .select('*')
      .eq('is_active', true)
      .eq('is_archived', false)
      .order('name', { ascending: true });
    return { data: (data || []) as CollectionActivity[], error };
  }

  async getStudentDuesByActivityIds(studentId: string, activityIds: string[]) {
    if (activityIds.length === 0) return [];
    const { data, error } = await supabase
      .from('student_dues')
      .select('*')
      .eq('student_id', studentId)
      .in('activity_id', activityIds);
    if (error) return [];
    return (data || []) as StudentDue[];
  }

  async restoreStudent(id: string) {
    const { data, error } = await supabase
      .from('students')
      .update({ is_archived: false })
      .eq('id', id)
      .select()
      .single();
    return { data: data as Student | null, error };
  }

  async createStudentAndAssignActivities(
    data: CreateStudentData,
    activityIds: string[] = []
  ) {
    const { data: student, error: studentError } = await this.createStudent(data);
    if (!student || studentError) return { data: null, error: studentError };

    if (activityIds.length === 0) {
      return { data: student as Student, error: null };
    }

    const existing = await this.getStudentDuesByActivityIds(student.id, activityIds);
    const missing = activityIds.filter(
      (activityId) => !existing.some((d) => d.activity_id === activityId)
    );

    if (missing.length === 0) {
      return { data: student as Student, error: null };
    }

    const activities = await this.getActivitiesByIds(missing);
    const dueRows = missing.map((activityId) => {
      const activity = activities.find((a) => a.id === activityId);
      return {
        student_id: student.id,
        activity_id: activityId,
        amount_due: activity?.default_amount_due ?? 0,
        is_exempt: false,
      };
    });

    const { data: dues, error: duesError } = await supabase
      .from('student_dues')
      .insert(dueRows)
      .select();
    if (duesError) {
      await supabase.from('students').delete().eq('id', student.id);
      return { data: null, error: duesError };
    }

    return {
      data: { ...student, dues: dues || [] } as Student & { dues: StudentDue[] },
      error: null,
    };
  }

  private async getActivitiesByIds(activityIds: string[]) {
    if (activityIds.length === 0) return [];
    const { data, error } = await supabase
      .from('collection_activities')
      .select('*')
      .in('id', activityIds);
    if (error) return [];
    return (data || []) as CollectionActivity[];
  }
}

export const studentsService = new StudentsService();