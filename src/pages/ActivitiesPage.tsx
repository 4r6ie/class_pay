import { useEffect, useState } from 'react';
import { Card, CardContent } from '../components/ui/Card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/Table';
import { Badge } from '../components/ui/Table';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { Modal, ConfirmDialog } from '../components/ui/Modal';
import { formatCurrency, parseCurrency } from '../utils/formatters';
import { Plus, Edit, Eye, Archive, Loader2, Trash2, AlertCircle, RefreshCw, RotateCcw } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useActivities } from '@/hooks/useActivities';
import { useToast } from '@/components/ui/Toast';
import type { CollectionActivity } from '@/types';

const activitySchema = z.object({
  name: z.string().min(1, 'Activity name is required'),
  description: z.string().optional(),
  default_amount_due: z.string().min(1, 'Amount is required').refine(val => parseCurrency(val) > 0, 'Amount must be greater than 0'),
  deadline: z.string().optional(),
  is_active: z.boolean(),
  assign_to_students: z.boolean().optional(),
});

type ActivityForm = z.infer<typeof activitySchema>;

export function ActivitiesPage() {
  const {
    activities,
    loading,
    error,
    fetchActivities,
    createActivity,
    createActivityWithAssignment,
    updateActivity,
    archiveActivity,
    restoreActivity,
    deleteActivity,
    syncRoster,
  } = useActivities();
  const { showToast } = useToast();
  const [showArchived, setShowArchived] = useState(false);
  const [creatingActivity, setCreatingActivity] = useState(false);
  const [editingActivity, setEditingActivity] = useState<CollectionActivity | null>(null);
  const [viewingActivity, setViewingActivity] = useState<CollectionActivity | null>(null);
  const [archivingActivity, setArchivingActivity] = useState<CollectionActivity | null>(null);
  const [restoringActivity, setRestoringActivity] = useState<CollectionActivity | null>(null);
  const [deletingActivity, setDeletingActivity] = useState<CollectionActivity | null>(null);
  const [syncingActivity, setSyncingActivity] = useState<CollectionActivity | null>(null);

  const createForm = useForm<ActivityForm>({
    resolver: zodResolver(activitySchema),
    defaultValues: {
      name: '',
      description: '',
      default_amount_due: '',
      deadline: '',
      is_active: true,
      assign_to_students: true,
    },
  });

  const editForm = useForm<ActivityForm>({
    resolver: zodResolver(activitySchema),
  });

  useEffect(() => {
    fetchActivities({ isArchived: showArchived });
  }, [showArchived, fetchActivities]);

  const handleCreate = async (data: ActivityForm) => {
    try {
      const payload = {
        name: data.name,
        description: data.description || null,
        default_amount_due: parseCurrency(data.default_amount_due),
        deadline: data.deadline || null,
        is_active: data.is_active,
      };

      const { error: createError } =
        data.assign_to_students === false
          ? await createActivity(payload)
          : await createActivityWithAssignment({
              ...payload,
              student_assignment: { mode: 'all_active' },
            });

      if (createError) throw createError;
      createForm.reset({
        name: '',
        description: '',
        default_amount_due: '',
        deadline: '',
        is_active: true,
        assign_to_students: true,
      });
      setCreatingActivity(false);
      showToast(
        data.assign_to_students === false
          ? 'Activity created without dues'
          : 'Activity created and assigned to active students',
        'success'
      );
    } catch (err) {
      console.error('Error creating activity:', err);
      showToast(err instanceof Error ? err.message : 'Failed to create activity', 'error');
    }
  };

  const handleEdit = (activity: CollectionActivity) => {
    editForm.reset({
      name: activity.name,
      description: activity.description || '',
      default_amount_due: formatCurrency(activity.default_amount_due),
      deadline: activity.deadline ? activity.deadline.split('T')[0] : '',
      is_active: activity.is_active,
    });
    setEditingActivity(activity);
  };

  const handleSaveEdit = async (data: ActivityForm) => {
    if (!editingActivity) return;

    try {
      const { error: updateError } = await updateActivity(editingActivity.id, {
        name: data.name,
        description: data.description || null,
        default_amount_due: parseCurrency(data.default_amount_due),
        deadline: data.deadline || null,
        is_active: data.is_active,
      });

      if (updateError) throw updateError;
      setEditingActivity(null);
      showToast('Activity updated successfully', 'success');
    } catch (err) {
      console.error('Error updating activity:', err);
      showToast(err instanceof Error ? err.message : 'Failed to update activity', 'error');
    }
  };

  const handleArchive = async () => {
    if (!archivingActivity) return;

    try {
      const { error: archiveError } = await archiveActivity(archivingActivity.id);
      if (archiveError) throw archiveError;
      setArchivingActivity(null);
      showToast('Activity archived successfully', 'success');
    } catch (err) {
      console.error('Error archiving activity:', err);
      showToast(err instanceof Error ? err.message : 'Failed to archive activity', 'error');
    }
  };

  const handleRestore = async () => {
    if (!restoringActivity) return;

    try {
      const { error: restoreError } = await restoreActivity(restoringActivity.id);
      if (restoreError) throw restoreError;
      setRestoringActivity(null);
      showToast('Activity restored successfully', 'success');
    } catch (err) {
      console.error('Error restoring activity:', err);
      showToast(err instanceof Error ? err.message : 'Failed to restore activity', 'error');
    }
  };

  const handleSyncRoster = async () => {
    if (!syncingActivity) return;

    try {
      const { data: addedCount, error: syncError } = await syncRoster(syncingActivity.id);
      if (syncError) throw syncError;
      setSyncingActivity(null);
      showToast(
        addedCount > 0
          ? `Added ${addedCount} student ${addedCount === 1 ? 'due' : 'dues'} from the active roster`
          : 'Roster already in sync — no new dues created',
        'success'
      );
    } catch (err) {
      console.error('Error syncing activity roster:', err);
      showToast(err instanceof Error ? err.message : 'Failed to sync roster', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deletingActivity) return;

    try {
      const { error } = await deleteActivity(deletingActivity.id);
      if (error) throw error;
      setDeletingActivity(null);
      showToast('Activity deleted permanently', 'success');
    } catch (err) {
      console.error('Error deleting activity:', err);
      showToast(err instanceof Error ? err.message : 'Failed to delete activity', 'error');
    }
  };

  const handleView = (activity: CollectionActivity) => {
    setViewingActivity(activity);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Collection Activities</h1>
          <p className="text-gray-500">Manage payment collection activities</p>
        </div>
        <Button onClick={() => setCreatingActivity(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Create Activity
        </Button>
      </div>

      {error && (
        <div
          className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm"
          role="alert"
        >
          <AlertCircle className="h-5 w-5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter */}
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
          />
          Show archived
        </label>
      </div>

      {/* Activities Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary-600 mx-auto mb-2" />
              <p className="text-gray-500">Loading activities...</p>
            </div>
          ) : activities.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              No collection activities found. Click &quot;Create Activity&quot; to add one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Default Amount</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="w-48">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activities.map((activity) => (
                    <TableRow key={activity.id}>
                      <TableCell>
                        <div>
                          <p className="font-medium">{activity.name}</p>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-xs truncate text-gray-500">
                        {activity.description || '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {formatCurrency(activity.default_amount_due)}
                      </TableCell>
                      <TableCell className="text-gray-500">
                        {activity.deadline ? new Date(activity.deadline).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Badge variant={activity.is_archived ? 'neutral' : (activity.is_active ? 'success' : 'warning')}>
                            {activity.is_archived ? 'Archived' : (activity.is_active ? 'Active' : 'Inactive')}
                          </Badge>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleView(activity)}
                            className="h-8 w-8 p-0"
                            aria-label="View activity"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {!activity.is_archived && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleEdit(activity)}
                              className="h-8 w-8 p-0"
                              aria-label="Edit activity"
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                          )}
                          {!activity.is_archived && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setSyncingActivity(activity)}
                              className="h-8 w-8 p-0 text-primary-600 hover:text-primary-700 hover:bg-primary-50"
                              aria-label="Sync activity roster"
                              title="Create dues for active students missing from this activity"
                            >
                              <RefreshCw className="h-4 w-4" />
                            </Button>
                          )}
                          {!activity.is_archived && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setArchivingActivity(activity)}
                              className="h-8 w-8 p-0 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                              aria-label="Archive activity"
                            >
                              <Archive className="h-4 w-4" />
                            </Button>
                          )}
                          {activity.is_archived && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setRestoringActivity(activity)}
                              className="h-8 w-8 p-0 text-green-600 hover:text-green-700 hover:bg-green-50"
                              aria-label="Restore activity"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </Button>
                          )}
                          {activity.is_archived && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDeletingActivity(activity)}
                              className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                              aria-label="Delete activity"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Activity Modal */}
      <Modal
        isOpen={creatingActivity}
        onClose={() => { createForm.reset({ name: '', description: '', default_amount_due: '', deadline: '', is_active: true, assign_to_students: true }); setCreatingActivity(false); }}
        title="Create Collection Activity"
        size="lg"
      >
        <form onSubmit={createForm.handleSubmit(handleCreate)} className="space-y-4">
          <Input
            label="Activity Name *"
            {...createForm.register('name')}
            error={createForm.formState.errors.name?.message}
          />
          <Input
            label="Description"
            {...createForm.register('description')}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Default Amount Due *"
              type="text"
              placeholder="₱0.00"
              {...createForm.register('default_amount_due')}
              error={createForm.formState.errors.default_amount_due?.message}
            />
            <Input
              label="Payment Deadline (optional)"
              type="date"
              {...createForm.register('deadline')}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="is_active"
              {...createForm.register('is_active')}
              className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
            <label htmlFor="is_active" className="text-sm text-gray-700">
              Active (available for payment recording)
            </label>
          </div>
          <div className="flex items-start gap-2">
            <input
              type="checkbox"
              id="assign_to_students"
              {...createForm.register('assign_to_students')}
              className="mt-0.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
            <label htmlFor="assign_to_students" className="text-sm text-gray-700">
              Create a due for every active student using this amount
              <span className="block text-xs text-gray-400">
                Uncheck to create the activity only. You can assign dues later.
              </span>
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="ghost" onClick={() => { createForm.reset({ name: '', description: '', default_amount_due: '', deadline: '', is_active: true, assign_to_students: true }); setCreatingActivity(false); }}>
              Cancel
            </Button>
            <Button type="submit">Create Activity</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Activity Modal */}
      <Modal
        isOpen={!!editingActivity}
        onClose={() => setEditingActivity(null)}
        title="Edit Collection Activity"
        size="lg"
      >
        <form onSubmit={editForm.handleSubmit(handleSaveEdit)} className="space-y-4">
          <Input
            label="Activity Name *"
            {...editForm.register('name')}
            error={editForm.formState.errors.name?.message}
          />
          <Input
            label="Description"
            {...editForm.register('description')}
          />
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Default Amount Due *"
              type="text"
              placeholder="₱0.00"
              {...editForm.register('default_amount_due')}
              error={editForm.formState.errors.default_amount_due?.message}
            />
            <Input
              label="Payment Deadline (optional)"
              type="date"
              {...editForm.register('deadline')}
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="edit_is_active"
              {...editForm.register('is_active')}
              className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
            <label htmlFor="edit_is_active" className="text-sm text-gray-700">
              Active (available for payment recording)
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="ghost" onClick={() => setEditingActivity(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Archive Confirmation */}
      <ConfirmDialog
        isOpen={!!archivingActivity}
        onClose={() => setArchivingActivity(null)}
        onConfirm={handleArchive}
        title="Archive Activity"
        message={`Are you sure you want to archive "${archivingActivity?.name}"? This will make it inactive for new payments but preserve all historical records.`}
        confirmText="Archive"
        variant="destructive"
      />

      {/* Restore Confirmation */}
      <ConfirmDialog
        isOpen={!!restoringActivity}
        onClose={() => setRestoringActivity(null)}
        onConfirm={handleRestore}
        title="Restore Activity"
        message={`Restore "${restoringActivity?.name}"? It will become active again and available for new payment records.`}
        confirmText="Restore"
      />

      {/* Roster Sync Confirmation */}
      <ConfirmDialog
        isOpen={!!syncingActivity}
        onClose={() => setSyncingActivity(null)}
        onConfirm={handleSyncRoster}
        title="Sync Activity Roster"
        message={`Create dues for active students who are not yet assigned to "${syncingActivity?.name}"? Existing dues are never changed.`}
        confirmText="Sync roster"
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deletingActivity}
        onClose={() => setDeletingActivity(null)}
        onConfirm={handleDelete}
        title="Delete Activity Permanently"
        message={`Are you sure you want to permanently delete "${deletingActivity?.name}"? Deletion is only allowed when the activity has no assigned dues or payments; archive it instead to keep history. This action cannot be undone.`}
        confirmText="Delete"
        cancelText="Cancel"
        variant="destructive"
      />

      {/* View Modal */}
      <Modal
        isOpen={!!viewingActivity}
        onClose={() => setViewingActivity(null)}
        title={viewingActivity?.name || 'Activity Details'}
        size="lg"
      >
        {viewingActivity && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">Default Amount Due</p>
                <p className="font-medium font-mono">{formatCurrency(viewingActivity.default_amount_due)}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Deadline</p>
                <p className="font-medium">{viewingActivity.deadline ? new Date(viewingActivity.deadline).toLocaleDateString() : '—'}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Status</p>
                <Badge variant={viewingActivity.is_archived ? 'neutral' : (viewingActivity.is_active ? 'success' : 'warning')}>
                  {viewingActivity.is_archived ? 'Archived' : (viewingActivity.is_active ? 'Active' : 'Inactive')}
                </Badge>
              </div>
            </div>
            {viewingActivity.description && (
              <div>
                <p className="text-sm text-gray-500">Description</p>
                <p className="font-medium">{viewingActivity.description}</p>
              </div>
            )}
            <div className="pt-4 border-t">
              <p className="text-sm text-gray-500">Created: {new Date(viewingActivity.created_at).toLocaleDateString()}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}