import { supabase } from '@/lib/supabase';
import type { CollectionActivity } from '@/types';

export interface ActivityFilters {
  isArchived?: boolean;
  isActive?: boolean;
}

export interface CreateActivityData {
  name: string;
  description?: string | null;
  default_amount_due: number;
  deadline?: string | null;
  is_active?: boolean;
}

export interface UpdateActivityData {
  name?: string;
  description?: string | null;
  default_amount_due?: number;
  deadline?: string | null;
  is_active?: boolean;
  is_archived?: boolean;
}

export class ActivitiesService {
  async getActivities(filters: ActivityFilters = {}) {
    let query = supabase.from('collection_activities').select('*');

    if (filters.isArchived !== undefined) {
      query = query.eq('is_archived', filters.isArchived);
    }

    if (filters.isActive !== undefined) {
      query = query.eq('is_active', filters.isActive);
    }

    query = query.order('created_at', { ascending: false }).limit(50);

    const { data, error } = await query;
    return { data: (data || []) as CollectionActivity[], error };
  }

  async getActivity(id: string) {
    const { data, error } = await supabase
      .from('collection_activities')
      .select('*')
      .eq('id', id)
      .single();
    return { data: data as CollectionActivity | null, error };
  }

  async createActivity(data: CreateActivityData) {
    const { data: newActivity, error } = await supabase
      .from('collection_activities')
      .insert(data)
      .select()
      .single();
    return { data: newActivity as CollectionActivity | null, error };
  }

  async updateActivity(id: string, updates: UpdateActivityData) {
    const { data, error } = await supabase
      .from('collection_activities')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    return { data: data as CollectionActivity | null, error };
  }

  async archiveActivity(id: string) {
    const { data, error } = await supabase
      .from('collection_activities')
      .update({ is_archived: true, is_active: false })
      .eq('id', id)
      .select()
      .single();
    return { data: data as CollectionActivity | null, error };
  }

  async deleteActivity(id: string) {
    const { error } = await supabase.from('collection_activities').delete().eq('id', id);
    return { error };
  }
}

export const activitiesService = new ActivitiesService();