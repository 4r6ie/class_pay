import { useEffect, useState, useMemo } from 'react';
import { useStudents } from '@/hooks/useStudents';
import { Card, CardContent } from '../components/ui/Card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { Badge } from '../components/ui/Table';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Modal, ConfirmDialog } from '../components/ui/Modal';
import { Search, Edit, Eye, Archive, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { STUDENT_CLASSIFICATIONS } from '@/types';

interface Student {
  id: string;
  student_number: number | null;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  classification: 'regular' | 'irregular';
  course_year: string | null;
  notes: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export function StudentsPage() {
  useAuth();
  const {
    students: allStudents,
    loading,
    fetchStudents,
    updateStudent,
    archiveStudent,
  } = useStudents();
  const [searchQuery, setSearchQuery] = useState('');
  const [classificationFilter, setClassificationFilter] = useState<'all' | 'regular' | 'irregular'>('all');
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [archivingStudent, setArchivingStudent] = useState<Student | null>(null);
  const [creatingStudent, setCreatingStudent] = useState(false);
  const [newStudent, setNewStudent] = useState({ last_name: '', first_name: '', student_number: '' });

  // Preserve the original sort order (by student number)
  const sortedStudents = useMemo(
    () =>
      [...allStudents].sort((a, b) => {
        const an = a.student_number ?? 0;
        const bn = b.student_number ?? 0;
        return an - bn;
      }),
    [allStudents]
  );



  useEffect(() => {
    fetchStudents({ classification: classificationFilter === 'all' ? undefined : classificationFilter, isArchived: false });
  }, [classificationFilter, fetchStudents]);

  const filteredStudents = sortedStudents.filter((student) => {
    const matchesClassification = classificationFilter === 'all' || student.classification === classificationFilter;
    if (!matchesClassification) return false;

    const query = searchQuery.toLowerCase();
    const fullName = `${student.last_name} ${student.first_name}`.toLowerCase();
    const studentNum = student.student_number?.toString() || '';
    return fullName.includes(query) || studentNum.includes(query);
  });

  const handleEdit = (student: Student) => {
    setEditingStudent(student);
    setNewStudent({
      last_name: student.last_name,
      first_name: student.first_name,
      student_number: student.student_number?.toString() || '',
    });
  };

  const handleSaveEdit = async () => {
    if (!editingStudent) return;
    try {
      await updateStudent(editingStudent.id, {
        last_name: newStudent.last_name,
        first_name: newStudent.first_name,
        student_number: newStudent.student_number ? parseInt(newStudent.student_number) : null,
      });
      setEditingStudent(null);
      await fetchStudents({ classification: classificationFilter === 'all' ? undefined : classificationFilter, isArchived: false });
    } catch {
      alert('Failed to update student');
    }
  };

  const handleArchive = async () => {
    if (!archivingStudent) return;
    try {
      await archiveStudent(archivingStudent.id);
      setArchivingStudent(null);
      await fetchStudents({ classification: classificationFilter === 'all' ? undefined : classificationFilter, isArchived: false });
    } catch {
      alert('Failed to archive student');
    }
  };

  const handleView = (student: Student) => {
    setViewingStudent(student);
  };

  const getFullName = (student: Student) => {
    const parts = [student.last_name, student.first_name];
    if (student.middle_name) parts.splice(1, 0, student.middle_name);
    return parts.join(' ');
  };

  const handleCreateStudent = async () => {
    if (!newStudent.last_name || !newStudent.first_name) return;
    try {
      await createStudent({
        last_name: newStudent.last_name,
        first_name: newStudent.first_name,
        student_number: newStudent.student_number ? parseInt(newStudent.student_number) : null,
        classification: 'irregular',
      });
      setCreatingStudent(false);
      setNewStudent({ last_name: '', first_name: '', student_number: '' });
      await fetchStudents({ classification: classificationFilter === 'all' ? undefined : classificationFilter, isArchived: false });
    } catch {
      alert('Failed to create student');
    }
  };

  const handleView = async (student: Student) => {
    setViewingStudent(student);
  };

  const getFullName = (student: Student) => {
    const parts = [student.last_name, student.first_name];
    if (student.middle_name) parts.splice(1, 0, student.middle_name);
    return parts.join(' ');
  };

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
            onChange={(e) => setClassificationFilter(e.target.value as 'all' | 'regular' | 'irregular')}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm"
          >
            {STUDENT_CLASSIFICATIONS.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
          <Button onClick={() => setCreatingStudent(true)}>
            <Plus className="h-4 w-4 mr-2" /> Add Student
          </Button>
        </div>
      </div>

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
            {filteredStudents.map((student) => (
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
                  <Button variant="ghost" size="sm" onClick={() => handleView(student)}>
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleEdit(student)}>
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setArchivingStudent(student)}>
                    <Archive className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {filteredStudents.length === 0 && (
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
          <Input
            label="Last Name *"
            value={newStudent.last_name}
            onChange={(e) => setNewStudent((prev) => ({ ...prev, last_name: e.target.value }))}
            required
          />
          <Input
            label="First Name *"
            value={newStudent.first_name}
            onChange={(e) => setNewStudent((prev) => ({ ...prev, first_name: e.target.value }))}
            required
          />
          <Input
            label="Student Number (optional)"
            value={newStudent.student_number}
            onChange={(e) => setNewStudent((prev) => ({ ...prev, student_number: e.target.value }))}
            placeholder="Leave blank for irregular students"
            type="number"
          />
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
          <Input
            label="Last Name *"
            value={newStudent.last_name}
            onChange={(e) => setNewStudent((prev) => ({ ...prev, last_name: e.target.value }))}
            placeholder="e.g. Reyes"
            required
          />
          <Input
            label="First Name *"
            value={newStudent.first_name}
            onChange={(e) => setNewStudent((prev) => ({ ...prev, first_name: e.target.value }))}
            placeholder="e.g. Juan"
            required
          />
          <Input
            label="Student Number (optional)"
            value={newStudent.student_number}
            onChange={(e) => setNewStudent((prev) => ({ ...prev, student_number: e.target.value }))}
            placeholder="Leave blank for irregular students"
            type="number"
          />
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