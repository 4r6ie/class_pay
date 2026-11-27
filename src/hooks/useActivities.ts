import { useState, useCallback } from 'react';
import { activitiesService } from '@/services/activities';
import type { CollectionActivity } from '@/types';

export function useActivities() {
  const [activities, setActivities] = useState<CollectionActivity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchActivities = useCallback(async (filters?: any) => {
    setLoading(true);
    setError(null);
    try {
      const { data, error } = await activitiesService.getActivities(filters);
      if (error) throw error;
      setActivities(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch activities');
    } finally {
      setLoading(false);
    }
  }, []);

  const createActivity = useCallback(async (data: any) => {
    try {
      const { data: newActivity, error } = await activitiesService.createActivity(data);
      if (error) throw error;
      if (newActivity) setActivities((prev) => [newActivity, ...prev]);
      return { data: newActivity, error };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to create activity');
      setError(e.message);
      return { data: null, error: e };
    }
  }, []);

  const updateActivity = useCallback(async (id: string, updates: any) => {
    try {
      const { data, error } = await activitiesService.updateActivity(id, updates);
      if (error) throw error;
      if (data) {
        setActivities((prev) => prev.map((a) => (a.id === id ? data : a)));
      }
      return { data, error };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to update activity');
      setError(e.message);
      return { data: null, error: e };
    }
  }, []);

  const archiveActivity = useCallback(async (id: string) => {
    try {
      const { data, error } = await activitiesService.archiveActivity(id);
      if (error) throw error;
      if (data) {
        setActivities((prev) => prev.map((a) => (a.id === id ? data : a)));
      }
      return { data, error };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to archive activity');
      setError(e.message);
      return { data: null, error: e };
    }
  }, []);

  const deleteActivity = useCallback(async (id: string) => {
    try {
      const { error } = await activitiesService.deleteActivity(id);
      if (error) throw error;
      setActivities((prev) => prev.filter((a) => a.id !== id));
      return { error: null };
    } catch (err) {
      const e = err instanceof Error ? err : new Error('Failed to delete activity');
      setError(e.message);
      return { error: e };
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