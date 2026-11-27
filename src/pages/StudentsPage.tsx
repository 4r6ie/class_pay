import { useEffect, useState, useMemo } from 'react';
import { useStudents } from '@/hooks/useStudents';
import { Card } from '../components/ui/Card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { Badge } from '../components/ui/Table';
import { Input, Select } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Modal, ConfirmDialog } from '../components/ui/Modal';
import { Search, Edit, Eye, Archive, Plus, Loader2, AlertCircle } from 'lucide-react';
import { STUDENT_CLASSIFICATIONS, type Student, type StudentClassification } from '@/types';

interface StudentFormState {
  last_name: string;
  first_name: string;
  middle_name: string;
  student_number: string;
  classification: StudentClassification;
  course_year: string;
}

function emptyStudentForm(): StudentFormState {
  return {
    last_name: '',
    first_name: '',
    middle_name: '',
    student_number: '',
    classification: 'irregular',
    course_year: '',
  };
}

function parseStudentNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : NaN;
}

export function StudentsPage() {
  const {
    students: allStudents,
    loading,
    error,
    fetchStudents,
    createStudent,
    updateStudent,
    archiveStudent,
  } = useStudents();
  const [searchQuery, setSearchQuery] = useState('');
  const [classificationFilter, setClassificationFilter] = useState<'all' | StudentClassification>('all');
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [archivingStudent, setArchivingStudent] = useState<Student | null>(null);
  const [creatingStudent, setCreatingStudent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState<StudentFormState>(emptyStudentForm);

  const sortedStudents = useMemo(
    () =>
      [...allStudents].sort((a, b) => {
        const aNumber = a.student_number ?? Number.MAX_SAFE_INTEGER;
        const bNumber = b.student_number ?? Number.MAX_SAFE_INTEGER;
        if (aNumber !== bNumber) return aNumber - bNumber;
        return `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`);
      }),
    [allStudents]
  );

  useEffect(() => {
    fetchStudents({
      classification: classificationFilter === 'all' ? undefined : classificationFilter,
      isArchived: false,
    });
  }, [classificationFilter, fetchStudents]);

  const filteredStudents = sortedStudents.filter((student) => {
    const matchesClassification =
      classificationFilter === 'all' || student.classification === classificationFilter;
    if (!matchesClassification) return false;

    const query = searchQuery.toLowerCase();
    const fullName = `${student.last_name} ${student.first_name} ${student.middle_name ?? ''}`.toLowerCase();
    const studentNumber = student.student_number?.toString() || '';
    return fullName.includes(query) || studentNumber.includes(query);
  });

  const getFullName = (student: Student) => {
    const parts = [student.last_name, student.first_name];
    if (student.middle_name) parts.splice(1, 0, student.middle_name);
    return parts.join(' ');
  };

  const reloadStudents = async () => {
    await fetchStudents({
      classification: classificationFilter === 'all' ? undefined : classificationFilter,
      isArchived: false,
    });
  };

  const openCreateModal = () => {
    setFormError(null);
    setStudentForm(emptyStudentForm());
    setCreatingStudent(true);
  };

  const handleEdit = (student: Student) => {
    setFormError(null);
    setStudentForm({
      last_name: student.last_name,
      first_name: student.first_name,
      middle_name: student.middle_name ?? '',
      student_number: student.student_number?.toString() ?? '',
      classification: student.classification,
      course_year: student.course_year ?? '',
    });
    setEditingStudent(student);
  };

  const validateStudentForm = (): number | null | false => {
    if (!studentForm.last_name.trim() || !studentForm.first_name.trim()) {
      setFormError('Last name and first name are required');
      return false;
    }

    const studentNumber = parseStudentNumber(studentForm.student_number);
    if (Number.isNaN(studentNumber)) {
      setFormError('Student number must be a positive whole number');
      return false;
    }

    return studentNumber;
  };

  const handleSaveEdit = async () => {
    if (!editingStudent) return;

    const studentNumber = validateStudentForm();
    if (studentNumber === false) return;

    setFormError(null);

    const { error: updateError } = await updateStudent(editingStudent.id, {
      student_number: studentNumber,
      last_name: studentForm.last_name.trim(),
      first_name: studentForm.first_name.trim(),
      middle_name: studentForm.middle_name.trim() || null,
      classification: studentForm.classification,
      course_year: studentForm.course_year.trim() || null,
    });

    if (updateError) {
      setFormError(updateError.message);
      return;
    }

    setEditingStudent(null);
    await reloadStudents();
  };

  const handleCreateStudent = async () => {
    const studentNumber = validateStudentForm();
    if (studentNumber === false) return;

    setFormError(null);

    const { error: createError } = await createStudent({
      student_number: studentNumber,
      last_name: studentForm.last_name.trim(),
      first_name: studentForm.first_name.trim(),
      middle_name: studentForm.middle_name.trim() || null,
      classification: studentForm.classification,
      course_year: studentForm.course_year.trim() || null,
    });

    if (createError) {
      setFormError(createError.message);
      return;
    }

    setCreatingStudent(false);
    setStudentForm(emptyStudentForm());
    await reloadStudents();
  };

  const handleArchive = async () => {
    if (!archivingStudent) return;

    setFormError(null);
    const { error: archiveError } = await archiveStudent(archivingStudent.id);

    if (archiveError) {
      setFormError(archiveError.message);
      return;
    }

    setArchivingStudent(null);
    await reloadStudents();
  };

  const handleView = (student: Student) => {
    setViewingStudent(student);
  };

  const displayedError = formError || error;

  const renderStudentFields = () => (
    <>
      <Input
        label="Last Name *"
        value={studentForm.last_name}
        onChange={(e) => setStudentForm((prev) => ({ ...prev, last_name: e.target.value }))}
        placeholder="e.g. Reyes"
        required
      />
      <Input
        label="First Name *"
        value={studentForm.first_name}
        onChange={(e) => setStudentForm((prev) => ({ ...prev, first_name: e.target.value }))}
        placeholder="e.g. Juan"
        required
      />
      <Input
        label="Middle Name (optional)"
        value={studentForm.middle_name}
        onChange={(e) => setStudentForm((prev) => ({ ...prev, middle_name: e.target.value }))}
      />
      <Input
        label="Student Number (optional)"
        value={studentForm.student_number}
        onChange={(e) => setStudentForm((prev) => ({ ...prev, student_number: e.target.value }))}
        placeholder="Leave blank for irregular students"
        type="number"
        min={1}
      />
      <Select
        label="Classification *"
        value={studentForm.classification}
        onChange={(e) =>
          setStudentForm((prev) => ({
            ...prev,
            classification: e.target.value as StudentClassification,
          }))
        }
        options={STUDENT_CLASSIFICATIONS}
      />
      <Input
        label="Course / Year (optional)"
        value={studentForm.course_year}
        onChange={(e) => setStudentForm((prev) => ({ ...prev, course_year: e.target.value }))}
        placeholder="e.g. BSIT 3-A"
      />
    </>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Students</h1>
          <p className="text-gray-500">Manage your class roster</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={classificationFilter}
            onChange={(e) => setClassificationFilter(e.target.value as 'all' | StudentClassification)}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm"
            aria-label="Filter students by classification"
          >
            <option value="all">All Students</option>
            {STUDENT_CLASSIFICATIONS.map((classification) => (
              <option key={classification.value} value={classification.value}>
                {classification.label}
              </option>
            ))}
          </select>
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4 mr-2" /> Add Student
          </Button>
        </div>
      </div>

      {displayedError && (
        <div
          className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm"
          role="alert"
        >
          <AlertCircle className="h-5 w-5 flex-shrink-0" />
          <span>{displayedError}</span>
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
        <Input
          placeholder="Search students..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead className="font-mono text-sm text-gray-500">Number</TableHead>
              <TableHead>Classification</TableHead>
              <TableHead>Course/Year</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && filteredStudents.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-gray-500">
                  <Loader2 className="h-6 w-6 animate-spin text-primary-600 mx-auto mb-2" />
                  Loading students...
                </TableCell>
              </TableRow>
            )}

            {!loading && filteredStudents.map((student) => (
              <TableRow key={student.id}>
                <TableCell>
                  <div className="font-medium text-gray-900">{getFullName(student)}</div>
                </TableCell>
                <TableCell className="font-mono text-sm text-gray-500">{student.student_number || '—'}</TableCell>
                <TableCell>
                  <Badge variant={student.classification === 'regular' ? 'success' : 'neutral'}>
                    {student.classification}
                  </Badge>
                </TableCell>
                <TableCell>{student.course_year || '—'}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => handleView(student)} aria-label="View student">
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleEdit(student)} aria-label="Edit student">
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setArchivingStudent(student)} aria-label="Archive student">
                    <Archive className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}

            {!loading && filteredStudents.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-gray-500">
                  No students found
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>

      {/* Edit Modal */}
      <Modal
        isOpen={!!editingStudent}
        onClose={() => setEditingStudent(null)}
        title="Edit Student"
        size="sm"
      >
        <div className="space-y-4">
          {renderStudentFields()}
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" onClick={() => setEditingStudent(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit}>Save Changes</Button>
          </div>
        </div>
      </Modal>

      {/* Create Student Modal */}
      <Modal
        isOpen={creatingStudent}
        onClose={() => setCreatingStudent(false)}
        title="Add Student"
        size="sm"
      >
        <div className="space-y-4">
          {renderStudentFields()}
          <div className="flex justify-end gap-3 pt-4">
            <Button variant="ghost" onClick={() => setCreatingStudent(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateStudent}>Add Student</Button>
          </div>
        </div>
      </Modal>

      {/* Archive Confirmation */}
      <ConfirmDialog
        isOpen={!!archivingStudent}
        onClose={() => setArchivingStudent(null)}
        onConfirm={handleArchive}
        title="Archive Student"
        message={`Are you sure you want to archive ${archivingStudent ? getFullName(archivingStudent) : 'this student'}? This will hide them from the active roster but preserve all payment records.`}
        confirmText="Archive"
        variant="destructive"
      />

      {/* View Modal */}
      <Modal
        isOpen={!!viewingStudent}
        onClose={() => setViewingStudent(null)}
        title={viewingStudent ? getFullName(viewingStudent) : 'Student Details'}
        size="lg"
      >
        {viewingStudent && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">Student Number</p>
                <p className="font-medium">{viewingStudent.student_number || '—'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Classification</p>
                <p className="font-medium capitalize">{viewingStudent.classification}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Course/Year</p>
                <p className="font-medium">{viewingStudent.course_year || '—'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Status</p>
                <Badge variant={viewingStudent.is_archived ? 'neutral' : 'success'}>
                  {viewingStudent.is_archived ? 'Archived' : 'Active'}
                </Badge>
              </div>
            </div>
            {viewingStudent.middle_name && (
              <div>
                <p className="text-sm text-gray-500">Middle Name</p>
                <p className="font-medium">{viewingStudent.middle_name}</p>
              </div>
            )}
            {viewingStudent.notes && (
              <div>
                <p className="text-sm text-gray-500">Notes</p>
                <p className="font-medium">{viewingStudent.notes}</p>
              </div>
            )}
            <div className="pt-4 border-t">
              <p className="text-sm text-gray-500">Created: {new Date(viewingStudent.created_at).toLocaleDateString()}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
