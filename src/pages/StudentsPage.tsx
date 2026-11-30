import { useEffect, useRef, useState } from 'react';
import { useStudents } from '@/hooks/useStudents';
import { Card } from '../components/ui/Card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/Table';
import { Badge } from '../components/ui/Table';
import { Input, Select } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Modal, ConfirmDialog } from '../components/ui/Modal';
import {
  Plus,
  Search,
  Eye,
  Edit,
  Archive,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  CheckCircle,
  AlertTriangle,
  Users,
  Inbox,
  FileText,
  MoreHorizontal,
  Upload,
} from 'lucide-react';
import { StudentForm } from './StudentForm';
import { BulkAddStudentsModal } from './BulkAddStudentsModal';
import {
  STUDENT_CLASSIFICATIONS,
  type Student,
  type StudentClassification,
  type StudentClassificationFilter,
  type StudentArchiveFilter,
  type SortField,
  type CollectionActivity,
} from '@/types';
import { studentsService } from '@/services/students';
import { reportsService } from '@/services/reports';
import { formatCurrency } from '@/utils/formatters';

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  return isMobile;
}

interface StudentFormData {
  last_name: string;
  first_name: string;
  middle_name: string;
  student_number: string;
  classification: StudentClassification;
  course_year: string;
  notes: string;
}

function toCreateData(data: StudentFormData): Parameters<typeof studentsService.createStudent>[0] {
  return {
    student_number: data.student_number ? Number(data.student_number) : null,
    last_name: data.last_name.trim(),
    first_name: data.first_name.trim(),
    middle_name: data.middle_name.trim() || null,
    classification: data.classification,
    course_year: data.course_year.trim() || null,
    notes: data.notes,
  };
}

function getFullName(student: Student): string {
  const parts = [student.last_name, student.first_name];
  if (student.middle_name) parts.splice(1, 0, student.middle_name);
  return parts.join(' ');
}

export function StudentsPage() {
  const isMobile = useIsMobile();

  const {
    students,
    loading,
    error,
    activeLoading,
    activeError,
    activeActivities,
    page,
    totalRecords,
    totalPages,
    searchQuery,
    stats,
    statsLoading,
    statsError,
    classificationFilter,
    isArchivedFilter,
    sortField,
    sortDirection,
    setSearchQuery,
    setClassificationFilter,
    setIsArchivedFilter,
    setSortField,
    setSortDirection,
    setPage: setPageSafe,
    recordBulkImport,
    refresh,
    fetchActiveActivities,
    archiveStudent,
    restoreStudent,
  } = useStudents();

  const [viewingStudent, setViewingStudent] = useState<Student | null>(null);
  const [creatingStudent, setCreatingStudent] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [archivingStudent, setArchivingStudent] = useState<Student | null>(null);
  const [restoringStudent, setRestoringStudent] = useState<Student | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [activityPrompt, setActivityPrompt] = useState<CollectionActivity[] | null>(null);
  const [selectedActivityIds, setSelectedActivityIds] = useState<string[]>([]);
  const promptResolve = useRef<((assign: string[] | null) => void) | null>(null);
  const [createFormKey, setCreateFormKey] = useState(0);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    void fetchActiveActivities();
  }, [fetchActiveActivities]);

  const activeStudentCount = stats?.active ?? 0;
  const archivedStudentCount = stats?.archived ?? 0;
  const totalStudentCount = stats?.total ?? totalRecords;

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortIcon = (field: SortField) => {
    if (sortField !== field) return <ChevronUp className="h-3 w-3 opacity-30" />;
    return sortDirection === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />;
  };

  const openView = (student: Student) => setViewingStudent(student);
  const closeView = () => setViewingStudent(null);
  const openCreateModal = () => {
    setFormError(null);
    setCreateFormKey((key) => key + 1);
    setCreatingStudent(true);
  };
  const closeCreateModal = () => {
    setCreatingStudent(false);
    setFormError(null);
  };
  const openEditModal = (student: Student) => setEditingStudent(student);
  const closeEditModal = () => {
    setEditingStudent(null);
    setFormError(null);
  };

  const handleEditSave = async (data: StudentFormData) => {
    if (!editingStudent) return;
    setFormError(null);
    const createData = toCreateData(data);
    const { error: updateError } = await studentsService.updateStudent(editingStudent.id, {
      student_number: createData.student_number,
      last_name: createData.last_name,
      first_name: createData.first_name,
      middle_name: createData.middle_name,
      classification: createData.classification,
      course_year: createData.course_year,
      notes: createData.notes,
    });
    if (updateError) {
      setFormError(updateError.message);
      return;
    }
    closeEditModal();
    await refresh();
  };

  const handleCreateSave = async (data: StudentFormData, saveAndAddAnother: boolean) => {
    setFormError(null);
    const createData = toCreateData(data);

    let selectedIds: string[] = [];
    if (activeActivities.length > 0) {
      const answer = await askActivityQuestion(activeActivities);
      if (answer === null) return;
      selectedIds = answer;
    }

    const result =
      selectedIds.length > 0
        ? await studentsService.createStudentAndAssignActivities(createData, selectedIds)
        : await studentsService.createStudent(createData);

    if (result.error) {
      setFormError(result.error.message);
      return;
    }

    if (saveAndAddAnother) {
      // Remount the form so its internal state is cleared for the next entry.
      setCreateFormKey((key) => key + 1);
      await refresh();
    } else {
      setCreatingStudent(false);
      await refresh();
    }
  };

  const askActivityQuestion = (activities: CollectionActivity[]): Promise<string[] | null> => {
    return new Promise((resolve) => {
      promptResolve.current = resolve;
      setSelectedActivityIds(activities.map((activity) => activity.id));
      setActivityPrompt(activities);
    });
  };

  const closeActivityPrompt = () => {
    promptResolve.current?.(null);
    setActivityPrompt(null);
    setSelectedActivityIds([]);
    promptResolve.current = null;
  };

  const confirmActivityAssign = () => {
    promptResolve.current?.(selectedActivityIds);
    setActivityPrompt(null);
    setSelectedActivityIds([]);
    promptResolve.current = null;
  };

  const toggleActivitySelection = (activityId: string) => {
    setSelectedActivityIds((prev) =>
      prev.includes(activityId) ? prev.filter((id) => id !== activityId) : [...prev, activityId]
    );
  };

  const handleExport = async () => {
    setExporting(true);
    setFormError(null);
    try {
      const filters = {
        classification: classificationFilter === 'all' ? undefined : classificationFilter,
        isArchived:
          isArchivedFilter === 'all' ? undefined : isArchivedFilter === 'active' ? false : true,
        search: searchQuery.trim() || undefined,
      };
      const { data, error: exportError } = await studentsService.getStudentsForExport(filters, {
        field: sortField,
        direction: sortDirection,
      });
      if (exportError) throw exportError;
      if (data.length === 0) {
        setFormError('There are no students matching the current filters to export.');
        return;
      }
      reportsService.exportToCSV(
        data.map((student) => ({
          'Student Number': student.student_number ?? '',
          'Last Name': student.last_name,
          'First Name': student.first_name,
          'Middle Name': student.middle_name ?? '',
          Classification: student.classification,
          'Course / Year': student.course_year ?? '',
          Notes: student.notes ?? '',
          Status: student.is_archived ? 'Archived' : 'Active',
          'Date Added': new Date(student.created_at).toLocaleDateString(),
        })),
        `students_${new Date().toISOString().slice(0, 10)}.csv`
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to export students');
    } finally {
      setExporting(false);
    }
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
    await refresh();
  };

  const handleRestore = async () => {
    if (!restoringStudent) return;
    setFormError(null);
    const { error: restoreError } = await restoreStudent(restoringStudent.id);
    if (restoreError) {
      setFormError(restoreError.message);
      return;
    }
    setRestoringStudent(null);
    await refresh();
  };

  const activeLoadingMessage = activeLoading ? 'Loading collection activities...' : activeError;

  const sortOptions: { field: SortField; label: string }[] = [
    { field: 'last_name', label: 'Last Name' },
    { field: 'first_name', label: 'First Name' },
    { field: 'student_number', label: 'Student Number' },
    { field: 'classification', label: 'Classification' },
    { field: 'created_at', label: 'Added Date' },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Students</h1>
          <p className="text-gray-500 mt-0.5">Manage your class roster</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => setBulkModalOpen(true)}>
            <Upload className="h-4 w-4 mr-1" /> Bulk Add
          </Button>
          <Button variant="outline" onClick={handleExport} loading={exporting}>
            <FileText className="h-4 w-4 mr-1" /> Export CSV
          </Button>
          <Button variant="primary" onClick={openCreateModal}>
            <Plus className="h-4 w-4 mr-2" /> Add Student
          </Button>
        </div>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-primary-100 p-3">
              <Users className="h-6 w-6 text-primary-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Active Students</p>
              <p className="text-2xl font-bold text-gray-900">
                {statsLoading && !stats ? '—' : activeStudentCount}
              </p>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-gray-100 p-3">
              <Archive className="h-6 w-6 text-gray-500" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Archived</p>
              <p className="text-2xl font-bold text-gray-900">
                {statsLoading && !stats ? '—' : archivedStudentCount}
              </p>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-green-100 p-3">
              <CheckCircle className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Active Activities</p>
              <p className="text-2xl font-bold text-gray-900">{activeActivities.length}</p>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-amber-100 p-3">
              <AlertTriangle className="h-6 w-6 text-amber-600" />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Total Students</p>
              <p className="text-2xl font-bold text-gray-900">
                {statsLoading && !stats ? '—' : totalStudentCount}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {(formError || error || statsError) && (
        <div
          className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm"
          role="alert"
        >
          <AlertTriangle className="h-5 w-5 flex-shrink-0" />
          <span>{formError || error || statsError}</span>
        </div>
      )}

      {activeLoadingMessage && (
        <div
          className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-700 text-sm"
          role="status"
        >
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-500 border-t-transparent" />
          <span>{activeLoadingMessage}</span>
        </div>
      )}

      {/* Filters + Search */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-3">
            <Select
              value={classificationFilter}
              onChange={(e) => setClassificationFilter(e.target.value as StudentClassificationFilter)}
              options={[
                { value: 'all', label: 'All Classifications' },
                ...STUDENT_CLASSIFICATIONS.map((c) => ({ value: c.value, label: c.label })),
              ]}
              placeholder="All classifications"
            />
            <Select
              value={isArchivedFilter}
              onChange={(e) => setIsArchivedFilter(e.target.value as StudentArchiveFilter)}
              options={[
                { value: 'all', label: 'All' },
                { value: 'active', label: 'Active' },
                { value: 'archived', label: 'Archived' },
              ]}
              placeholder="Status"
            />
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search students..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1">
          {sortOptions.map((opt) => (
            <button
              key={opt.field}
              type="button"
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                sortField === opt.field
                  ? 'bg-primary-600 text-white border-primary-600'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              }`}
              onClick={() => handleSort(opt.field)}
              title="Click to sort"
            >
              <span className="hidden sm:inline">{opt.label}</span>
              <span className="sm:hidden">{opt.label.split(' ')[0]}</span>
              <span className="ml-1">{sortIcon(opt.field)}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* Table / Cards */}
      {loading && students.length === 0 && (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded bg-gray-100" />
          ))}
        </div>
      )}

      {!loading && students.length === 0 && activeStudentCount === 0 && (
        <div className="text-center py-16">
          <Inbox className="h-12 w-12 text-gray-300 mx-auto" />
          <h3 className="mt-4 text-lg font-semibold text-gray-700">No students yet</h3>
          <p className="text-gray-500 mt-1">Get started by adding your first student.</p>
          <Button variant="primary" className="mt-4" onClick={openCreateModal}>
            <Plus className="h-4 w-4 mr-1" /> Add Student
          </Button>
        </div>
      )}

      {!loading && students.length === 0 && activeStudentCount > 0 && (
        <div className="text-center py-16">
          <Search className="h-12 w-12 text-gray-300 mx-auto" />
          <h3 className="mt-4 text-lg font-semibold text-gray-700">No students found</h3>
          <p className="text-gray-500 mt-1">Try adjusting your search or filters.</p>
        </div>
      )}

      {!loading && students.length > 0 && (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-48">
                  <div className="flex items-center gap-1">
                    <span className="font-medium text-gray-500">Student</span>
                    {sortIcon('last_name')}
                  </div>
                </TableHead>
                <TableHead className="font-mono text-sm text-gray-500">
                  <div className="flex items-center gap-1">
                    <span className="font-medium text-gray-500">Number</span>
                    {sortIcon('student_number')}
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-1">
                    <span className="font-medium text-gray-500">Classification</span>
                    {sortIcon('classification')}
                  </div>
                </TableHead>
                <TableHead>
                  <div className="flex items-center gap-1">
                    <span className="font-medium text-gray-500">Course / Year</span>
                    {sortIcon('student_number')}
                  </div>
                </TableHead>
                <TableHead className="text-right">
                  <div className="flex items-center justify-end gap-1">
                    <span className="font-medium text-gray-500">Actions</span>
                    <MoreHorizontal className="h-4 w-4" />
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {students.map((student) => (
                <TableRow key={student.id}>
                  <TableCell>
                    <div className="font-medium text-gray-900">{student.last_name}, {student.first_name}</div>
                    {student.middle_name && <div className="text-xs text-gray-500">{student.middle_name}</div>}
                  </TableCell>
                  <TableCell className="font-mono text-sm text-gray-500">{student.student_number || '—'}</TableCell>
                  <TableCell>
                    <Badge variant={student.classification === 'regular' ? 'success' : 'neutral'}>
                      {student.classification}
                    </Badge>
                  </TableCell>
                  <TableCell>{student.course_year || '—'}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => openView(student)} aria-label="View student">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEditModal(student)} aria-label="Edit student">
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setArchivingStudent(student)} aria-label="Archive student">
                        <Archive className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {isMobile && (
            <div className="mt-4 space-y-2">
              {students.map((student) => (
                <Card key={student.id} className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-gray-900">{student.last_name}, {student.first_name}</p>
                    <p className="text-xs text-gray-500">
                      {student.student_number || 'No number'} · {student.classification} · {student.course_year}
                    </p>
                  </div>
                  <div className="flex gap-1 flex-shrink-0">
                    <Button variant="ghost" size="sm" onClick={() => openView(student)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => openEditModal(student)}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setArchivingStudent(student)}>
                      <Archive className="h-4 w-4" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Pagination */}
      {!loading && totalPages > 1 && (
        <div className="flex items-center justify-between pt-4 border-t border-gray-100">
          <p className="text-sm text-gray-500">
            Page {page} of {totalPages} · {totalRecords} total students
          </p>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setPageSafe(1)} disabled={page === 1 || loading}>
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">First</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPageSafe(page - 1)} disabled={page === 1 || loading}>
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Previous</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPageSafe(page + 1)} disabled={page === totalPages || loading}>
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="sm" onClick={() => setPageSafe(totalPages)} disabled={page === totalPages || loading}>
              <span className="hidden sm:inline">Last</span>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* View Modal */}
      <Modal
        isOpen={!!viewingStudent}
        onClose={closeView}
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
                <Badge variant={viewingStudent.classification === 'regular' ? 'success' : 'neutral'}>
                  {viewingStudent.classification}
                </Badge>
              </div>
              <div>
                <p className="text-sm text-gray-500">Course / Year</p>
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
            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              {viewingStudent.is_archived ? (
                <Button variant="secondary" onClick={() => setRestoringStudent(viewingStudent)}>
                  Restore
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setArchivingStudent(viewingStudent)}>
                  Archive
                </Button>
              )}
              <Button variant="secondary" onClick={closeView}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={!!editingStudent} onClose={closeEditModal} title="Edit Student" size="sm">
        <StudentForm
          initialValues={editingStudent ?? undefined}
          isEdit
          existingStudents={students.filter((s) => !s.is_archived)}
          onSave={handleEditSave}
          onCancel={closeEditModal}
        />
      </Modal>

      {/* Create Modal */}
      <Modal isOpen={creatingStudent} onClose={closeCreateModal} title="Add Student" size="sm">
        <StudentForm
          key={createFormKey}
          initialValues={undefined}
          isEdit={false}
          existingStudents={students.filter((s) => !s.is_archived)}
          onSave={handleCreateSave}
          onCancel={closeCreateModal}
          submitLabel="Add Student"
        />
      </Modal>

      {/* Activity Prompt */}
      {activityPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={closeActivityPrompt}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Add this student to activities?</h3>
                <p className="text-sm text-gray-500 mt-1">{activityPrompt.length} active collection activity(s) are available.</p>
              </div>
              <Button variant="ghost" size="sm" onClick={closeActivityPrompt}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="mt-4 space-y-2">
              {activityPrompt.map((activity) => (
                <label key={activity.id} className="flex items-center gap-3 rounded-lg border border-gray-100 p-3 hover:bg-gray-50">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                    checked={selectedActivityIds.includes(activity.id)}
                    onChange={() => toggleActivitySelection(activity.id)}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{activity.name}</p>
                    <p className="text-xs text-gray-500">{activity.description || 'No description'}</p>
                  </div>
                  <span className="text-sm font-semibold text-gray-900 font-mono">
                    {formatCurrency(activity.default_amount_due)}
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button variant="primary" onClick={confirmActivityAssign}>
                <CheckCircle className="h-4 w-4 mr-1" />
                Assign {selectedActivityIds.length} selected
              </Button>
              <Button variant="secondary" onClick={closeActivityPrompt}>
                <X className="h-4 w-4 mr-1" /> Skip
              </Button>
            </div>
          </div>
        </div>
      )}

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

      {/* Restore Confirmation */}
      <ConfirmDialog
        isOpen={!!restoringStudent}
        onClose={() => setRestoringStudent(null)}
        onConfirm={handleRestore}
        title="Restore Student"
        message={`Are you sure you want to restore ${restoringStudent ? getFullName(restoringStudent) : 'this student'}? Their records will become visible again.`}
        confirmText="Restore"
        variant="primary"
      />

      {/* Bulk Import Modal */}
      <BulkAddStudentsModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        activeActivities={activeActivities}
        existingStudents={students}
        onImport={async (rows, activityIds, assignToActivities) => {
          const result = await recordBulkImport(rows, activityIds, assignToActivities);
          if (result.success > 0) await refresh();
          return result;
        }}
      />
    </div>
  );
}
