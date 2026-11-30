import { describe, it, expect } from 'vitest';
import { toStudentFormData } from './student-form-data';
import type { Student } from '@/types';

function makeStudent(overrides: Partial<Student> = {}): Student {
  return {
    id: 'student-1',
    student_number: 42,
    last_name: 'Dela Cruz',
    first_name: 'Maria',
    middle_name: 'Santos',
    classification: 'regular',
    course_year: 'Grade 5',
    notes: 'Existing notes',
    is_archived: false,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('StudentForm edit initialization', () => {
  it('maps an existing student record into every editable form field', () => {
    const form = toStudentFormData(makeStudent());

    expect(form).toEqual({
      last_name: 'Dela Cruz',
      first_name: 'Maria',
      middle_name: 'Santos',
      student_number: '42',
      classification: 'regular',
      course_year: 'Grade 5',
      notes: 'Existing notes',
    });
  });

  it('uses empty strings for nullable fields', () => {
    const form = toStudentFormData(
      makeStudent({ student_number: null, middle_name: null, course_year: null, notes: null })
    );

    expect(form.student_number).toBe('');
    expect(form.middle_name).toBe('');
    expect(form.course_year).toBe('');
    expect(form.notes).toBe('');
  });
});
