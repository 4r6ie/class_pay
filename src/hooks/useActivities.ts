import { useCallback, useState } from 'react';
import {
  activitiesService,
  type ActivityFilters,
  type CreateActivityData,
  type UpdateActivityData,
} from '@/services/activities';
import type { CollectionActivity } from '@/types';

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

  return {
    activities,
    loading,
    error,
    fetchActivities,
    createActivity,
    updateActivity,
    archiveActivity,
    deleteActivity,
  };
}
