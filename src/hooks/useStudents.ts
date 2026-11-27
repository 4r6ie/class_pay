import { useState, useCallback } from 'react';
import { studentsService } from '@/services/students';
import type { Student } from '@/types';

export function useStudents() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchStudents = useCallback(async (filters?: any) => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await studentsService.getStudents(filters);
      if (error) throw error;
      setStudents(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch students');
    } finally {
      setLoading(false);
    }
  }, []);

  const createStudent = useCallback(async (data: any) => {
    try {
      const { data: newStudent, error } = await studentsService.createStudent(data);
      if (error) throw error;
      if (newStudent) setStudents((prev) => [...prev, newStudent]);
      return { data: newStudent, error };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to create student');
      setError(e.message);
      return { data: null, error: e };
    }
  }, []);

  const updateStudent = useCallback(async (id: string, updates: any) => {
    try {
      const { data, error } = await studentsService.updateStudent(id, updates);
      if (error) throw error;
      if (data) {
        setStudents((prev) => prev.map((s) => (s.id === id ? data : s)));
      }
      return { data, error };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to update student');
      setError(e.message);
      return { data: null, error: e };
    }
  }, []);

  const archiveStudent = useCallback(async (id: string) => {
    try {
      const { data, error } = await studentsService.archiveStudent(id);
      if (error) throw error;
      if (data) {
        setStudents((prev) => prev.map((s) => (s.id === id ? data : s)));
      }
      return { data, error };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to archive student');
      setError(e.message);
      return { data: null, error: e };
    }
  }, []);

  const deleteStudent = useCallback(async (id: string) => {
    try {
      const { error } = await studentsService.deleteStudent(id);
      if (error) throw error;
      setStudents((prev) => prev.filter((s) => s.id !== id));
      return { error: null };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to delete student');
      setError(e.message);
      return { error: e };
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