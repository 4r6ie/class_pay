import { supabase } from '@/lib/supabase';
import type { Student } from '@/types';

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
}

export const studentsService = new StudentsService();