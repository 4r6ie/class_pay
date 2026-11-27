import { useCallback, useState } from 'react';
import {
  studentsService,
  type CreateStudentData,
  type StudentFilters,
  type UpdateStudentData,
} from '@/services/students';
import type { Student } from '@/types';

export function useStudents() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStudents = useCallback(async (filters: StudentFilters = {}) => {
    setLoading(true);
    setError(null);

    try {
      const { data, error: serviceError } = await studentsService.getStudents(filters);
      if (serviceError) throw serviceError;
      setStudents(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch students');
    } finally {
      setLoading(false);
    }
  }, []);

  const createStudent = useCallback(async (data: CreateStudentData) => {
    setError(null);

    try {
      const { data: newStudent, error: serviceError } =
        await studentsService.createStudent(data);
      if (serviceError) throw serviceError;
      if (newStudent) setStudents((prev) => [...prev, newStudent]);
      return { data: newStudent, error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to create student');
      setError(normalized.message);
      return { data: null, error: normalized };
    }
  }, []);

  const updateStudent = useCallback(async (id: string, updates: UpdateStudentData) => {
    setError(null);

    try {
      const { data, error: serviceError } = await studentsService.updateStudent(id, updates);
      if (serviceError) throw serviceError;
      if (data) {
        setStudents((prev) => prev.map((student) => (student.id === id ? data : student)));
      }
      return { data, error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to update student');
      setError(normalized.message);
      return { data: null, error: normalized };
    }
  }, []);

  const archiveStudent = useCallback(async (id: string) => {
    setError(null);

    try {
      const { data, error: serviceError } = await studentsService.archiveStudent(id);
      if (serviceError) throw serviceError;
      if (data) {
        setStudents((prev) => prev.map((student) => (student.id === id ? data : student)));
      }
      return { data, error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to archive student');
      setError(normalized.message);
      return { data: null, error: normalized };
    }
  }, []);

  const deleteStudent = useCallback(async (id: string) => {
    setError(null);

    try {
      const { error: serviceError } = await studentsService.deleteStudent(id);
      if (serviceError) throw serviceError;
      setStudents((prev) => prev.filter((student) => student.id !== id));
      return { error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to delete student');
      setError(normalized.message);
      return { error: normalized };
    }
  }, []);

  return {
    students,
    loading,
    error,
    fetchStudents,
    createStudent,
    updateStudent,
    archiveStudent,
    deleteStudent,
  };
}
