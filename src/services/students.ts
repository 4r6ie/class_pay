import { supabase } from '@/lib/supabase';
import type { Student, StudentDue, CollectionActivity, SortField } from '@/types';

export interface StudentFilters {
  classification?: 'regular' | 'irregular';
  isArchived?: boolean;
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

    if (filters.classification) {
      query = query.eq('classification', filters.classification);
    }

    if (filters.isArchived !== undefined) {
      query = query.eq('is_archived', filters.isArchived);
    }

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

    let query = supabase
      .from('students')
      .select('*', { count: 'exact', head: true })
      .range(offset, offset + pageSize - 1);

    if (filters.classification) {
      query = query.eq('classification', filters.classification);
    }

    if (filters.isArchived !== undefined) {
      query = query.eq('is_archived', filters.isArchived);
    }

    const sortField = sort?.field ?? 'last_name';
    const sortDirection = sort?.direction ?? 'asc';
    query = query.order(sortField, { ascending: sortDirection === 'asc' });

    const { data, error, count } = await query;
    return { data: (data || []) as Student[], count: count || 0, error };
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
    const missing = activityIds.filter((activityId) =>
      existing.some((d) => d.activity_id === activityId)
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