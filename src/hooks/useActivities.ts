import { useCallback, useState } from 'react';
import {
  activitiesService,
  type ActivityFilters,
  type CreateActivityData,
  type CreateActivityWithAssignmentData,
  type UpdateActivityData,
} from '@/services/activities';
import type { CollectionActivity, StudentDue } from '@/types';

export function useActivities() {
  const [activities, setActivities] = useState<CollectionActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchActivities = useCallback(async (filters: ActivityFilters = {}) => {
    setLoading(true);
    setError(null);

    try {
      const { data, error: serviceError } = await activitiesService.getActivities(filters);
      if (serviceError) throw serviceError;
      setActivities(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch activities');
    } finally {
      setLoading(false);
    }
  }, []);

  const createActivity = useCallback(async (data: CreateActivityData) => {
    setError(null);

    try {
      const { data: newActivity, error: serviceError } =
        await activitiesService.createActivity(data);
      if (serviceError) throw serviceError;
      if (newActivity) setActivities((prev) => [newActivity, ...prev]);
      return { data: newActivity, error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to create activity');
      setError(normalized.message);
      return { data: null, error: normalized };
    }
  }, []);

  const createActivityWithAssignment = useCallback(
    async (data: CreateActivityWithAssignmentData) => {
      setError(null);

      try {
        const { data: newActivity, error: serviceError } =
          await activitiesService.createActivityWithAssignment(data);
        if (serviceError) throw serviceError;
        if (newActivity) setActivities((prev) => [newActivity, ...prev]);
        return { data: newActivity, error: null };
      } catch (err) {
        const normalized = err instanceof Error ? err : new Error('Failed to create activity');
        setError(normalized.message);
        return { data: null, error: normalized };
      }
    },
    [],
  );

  const updateActivity = useCallback(async (id: string, updates: UpdateActivityData) => {
    setError(null);

    try {
      const { data, error: serviceError } = await activitiesService.updateActivity(id, updates);
      if (serviceError) throw serviceError;
      if (data) {
        setActivities((prev) => prev.map((activity) => (activity.id === id ? data : activity)));
      }
      return { data, error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to update activity');
      setError(normalized.message);
      return { data: null, error: normalized };
    }
  }, []);

  const archiveActivity = useCallback(async (id: string) => {
    setError(null);

    try {
      const { data, error: serviceError } = await activitiesService.archiveActivity(id);
      if (serviceError) throw serviceError;
      if (data) {
        setActivities((prev) => prev.map((activity) => (activity.id === id ? data : activity)));
      }
      return { data, error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to archive activity');
      setError(normalized.message);
      return { data: null, error: normalized };
    }
  }, []);

  const restoreActivity = useCallback(
    async (id: string) => {
      setError(null);

      try {
        const { data, error: serviceError } = await activitiesService.restoreActivity(id);
        if (serviceError) throw serviceError;
        if (data) {
          setActivities((prev) =>
            prev.map((activity) => (activity.id === id ? data : activity)),
          );
        }
        return { data, error: null };
      } catch (err) {
        const normalized = err instanceof Error ? err : new Error('Failed to restore activity');
        setError(normalized.message);
        return { data: null, error: normalized };
      }
    },
    [],
  );

  const deleteActivity = useCallback(async (id: string) => {
    setError(null);

    try {
      const { error: serviceError } = await activitiesService.deleteActivity(id);
      if (serviceError) throw serviceError;
      setActivities((prev) => prev.filter((activity) => activity.id !== id));
      return { error: null };
    } catch (err) {
      const normalized = err instanceof Error ? err : new Error('Failed to delete activity');
      setError(normalized.message);
      return { error: normalized };
    }
  }, []);

  const getActivityDetail = useCallback(
    async (id: string) => {
      const { activity, summary, dues, dueBalances, errors } =
        await activitiesService.getActivityDetail(id);
      return { activity, summary, dues, dueBalances, errors };
    },
    [],
  );

  const updateStudentDue = useCallback(
    async (
      id: string,
      updates: Partial<Pick<StudentDue, 'amount_due' | 'is_exempt' | 'exemption_reason'>>,
    ) => {
      const { data, error } = await activitiesService.updateStudentDue(id, updates);
      return { data: data as StudentDue | null, error };
    },
    [],
  );

  const updateExemption = useCallback(
    async (dueId: string, is_exempt: boolean, exemption_reason: string | null = null) => {
      const { data, error } = await activitiesService.updateExemption(dueId, is_exempt, exemption_reason);
      return { data: data as StudentDue | null, error };
    },
    [],
  );

  const syncRoster = useCallback(
    async (activityId: string) => {
      const { data, added, error } = await activitiesService.syncRoster(activityId);
      return { data, added, error };
    },
    [],
  );

  const getActiveStudents = useCallback(async () => {
    const { data, error } = await activitiesService.getApplicableStudents({ mode: 'all_active' });
    return { data: data || [], error };
  }, []);

  return {
    activities,
    loading,
    error,
    fetchActivities,
    createActivity,
    createActivityWithAssignment,
    getActivityDetail,
    updateActivity,
    archiveActivity,
    restoreActivity,
    deleteActivity,
    updateStudentDue,
    updateExemption,
    syncRoster,
    getActiveStudents,
  };
}
