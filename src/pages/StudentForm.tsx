import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { STUDENT_CLASSIFICATIONS, type Student, type StudentClassification } from '@/types';
import { toStudentFormData, type StudentFormData } from './student-form-data';

export type { StudentFormData };

interface StudentFormProps {
  initialValues?: Student;
  isEdit?: boolean;
  existingStudents: Student[];
  onSave: (data: StudentFormData, saveAndAddAnother: boolean) => Promise<void>;
  onCancel: () => void;
  submitLabel?: string;
}

function emptyForm(): StudentFormData {
  return {
    last_name: '',
    first_name: '',
    middle_name: '',
    student_number: '',
    classification: 'irregular',
    course_year: '',
    notes: '',
  };
}

function parseStudentNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value >= 1 ? value : null;
}

function formatStudentNumber(raw: string): string {
  const parsed = parseStudentNumber(raw);
  return parsed === null ? '' : String(parsed);
}

function getDuplicateMessage(
  existingActive: Student[],
  candidate: Pick<StudentFormData, 'last_name' | 'first_name' | 'student_number'>,
  excludeId: string | null
): string | null {
  const { last_name, first_name, student_number } = candidate;
  const lowerLastName = last_name.trim().toLowerCase();
  const lowerFirstName = first_name.trim().toLowerCase();

  for (const student of existingActive) {
    if (excludeId !== null && student.id === excludeId) continue;
    const matchesName =
      student.last_name.toLowerCase() === lowerLastName &&
      student.first_name.toLowerCase() === lowerFirstName;
    const matchesNumber =
      student_number !== '' &&
      student.student_number !== null &&
      student.student_number.toString() === student_number.trim();

    if (matchesName || matchesNumber) {
      return `A student with the name "${last_name} ${first_name}" or student number ${student_number} already exists`;
    }
  }
  return null;
}

export function StudentForm({
  initialValues,
  isEdit = false,
  existingStudents,
  onSave,
  onCancel,
  submitLabel = 'Save',
}: StudentFormProps) {
  const [form, setForm] = useState<StudentFormData>(() =>
    initialValues ? toStudentFormData(initialValues) : emptyForm()
  );
  const [errors, setErrors] = useState<Partial<Record<keyof StudentFormData, string>>>({});
  const [duplicateError, setDuplicateError] = useState<string | null>(null);

  // Re-initialize when the modal switches to a different student. Without this
  // the edit form stayed blank after the first mount because initialValues was
  // never copied into state.
  useEffect(() => {
    setForm(initialValues ? toStudentFormData(initialValues) : emptyForm());
    setErrors({});
    setDuplicateError(null);
  }, [initialValues]);

  const activeStudents = useMemo(() => existingStudents.filter((s) => !s.is_archived), [existingStudents]);

  const setValue = <K extends keyof StudentFormData>(key: K, value: StudentFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'student_number') {
      setForm((prev) => ({ ...prev, student_number: formatStudentNumber(value as string) }));
    }
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = (): { valid: boolean; data: StudentFormData; errors: Partial<Record<keyof StudentFormData, string>> } => {
    const nextErrors: Partial<Record<keyof StudentFormData, string>> = {};
    let valid = true;

    if (!form.last_name.trim()) {
      nextErrors.last_name = 'Last name is required';
      valid = false;
    }
    if (!form.first_name.trim()) {
      nextErrors.first_name = 'First name is required';
      valid = false;
    }
    if (form.student_number.trim() !== '' && parseStudentNumber(form.student_number) === null) {
      nextErrors.student_number = 'Student number must be a positive whole number';
      valid = false;
    }

    return { valid, data: form, errors: nextErrors };
  };

  const handleDuplicateCheck = async (): Promise<void> => {
    const duplicateMsg = await getDuplicateMessage(activeStudents, form, isEdit ? initialValues?.id ?? null : null);
    setDuplicateError(duplicateMsg);
  };

  const handleSubmit = async (saveAndAddAnother = false, event?: FormEvent) => {
    if (event) event.preventDefault();
    const { valid, data, errors: fieldErrors } = validate();
    if (!valid) {
      setErrors(fieldErrors);
      return;
    }

    if (activeStudents.length > 0) {
      const duplicateMsg = await getDuplicateMessage(activeStudents, data, isEdit ? initialValues?.id ?? null : null);
      if (duplicateMsg) {
        setDuplicateError(duplicateMsg);
        setErrors((prev) => ({ ...prev, last_name: duplicateMsg }));
        return;
      }
    }

    setDuplicateError(null);
    await onSave(data, saveAndAddAnother);
  };

  return (
    <form onSubmit={(event) => handleSubmit(false, event)} className="space-y-4" noValidate>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <Input
            label="Last Name *"
            value={form.last_name}
            onChange={(e) => setValue('last_name', e.target.value)}
            placeholder="e.g. Reyes"
            required
            error={errors.last_name}
            onBlur={handleDuplicateCheck}
          />
        </div>
        <div className="sm:col-span-2">
          <Input
            label="First Name *"
            value={form.first_name}
            onChange={(e) => setValue('first_name', e.target.value)}
            placeholder="e.g. Juan"
            required
            error={errors.first_name}
            onBlur={handleDuplicateCheck}
          />
        </div>
        <div className="sm:col-span-2">
          <Input
            label="Middle Name (optional)"
            value={form.middle_name}
            onChange={(e) => setValue('middle_name', e.target.value)}
            placeholder="Leave blank if none"
          />
        </div>
        <div className="sm:col-span-2">
          <Input
            label="Student Number (optional)"
            value={form.student_number}
            onChange={(e) => setValue('student_number', e.target.value)}
            placeholder="Leave blank for irregular students"
            type="number"
            min={1}
            error={errors.student_number}
          />
        </div>
        <div>
          <label className="mb-1.5 block text-sm font-medium text-gray-700">
            Classification <span className="text-red-500">*</span>
          </label>
          <Select
            value={form.classification}
            onChange={(e) => setValue('classification', e.target.value as StudentClassification)}
            options={STUDENT_CLASSIFICATIONS}
            error={errors.classification}
          />
        </div>
        <div className="sm:col-span-2">
          <Input
            label="Course / Year (optional)"
            value={form.course_year}
            onChange={(e) => setValue('course_year', e.target.value)}
            placeholder="e.g. BSIT 3-A"
          />
        </div>
        <div className="sm:col-span-2">
          <Textarea
            label="Notes (optional)"
            value={form.notes}
            onChange={(e) => setValue('notes', e.target.value)}
            placeholder="Additional remarks"
            rows={3}
          />
        </div>
      </div>

      {duplicateError && (
        <div
          className="flex items-start gap-2 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-sm"
          role="alert"
        >
          <svg
            className="h-5 w-5 flex-shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z"
            />
          </svg>
          <span>{duplicateError}</span>
        </div>
      )}

      {!isEdit && (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex gap-2">
            <Button
              type="submit"
              variant="primary"
              className="flex-1 sm:flex-1"
              name="save"
              value="save"
            >
              {submitLabel}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleSubmit(true)}
            >
              Save &amp; Add Another
            </Button>
          </div>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      )}

      {isEdit && (
        <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Save Changes
          </Button>
        </div>
      )}

      <p className="text-xs text-gray-400">
        Fields marked with <span className="text-red-500 font-medium">*</span> are required.
      </p>
    </form>
  );
}
