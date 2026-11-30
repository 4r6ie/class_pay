import type { Student } from '@/types';

export interface StudentFormData {
  last_name: string;
  first_name: string;
  middle_name: string;
  student_number: string;
  classification: Student['classification'];
  course_year: string;
  notes: string;
}

/** Maps a stored student record into the editable form shape. */
export function toStudentFormData(student: Student): StudentFormData {
  return {
    last_name: student.last_name,
    first_name: student.first_name,
    middle_name: student.middle_name ?? '',
    student_number:
      student.student_number === null || student.student_number === undefined
        ? ''
        : String(student.student_number),
    classification: student.classification,
    course_year: student.course_year ?? '',
    notes: student.notes ?? '',
  };
}
