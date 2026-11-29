import { supabase } from '@/lib/supabase';
import type { CollectionActivity, Student, StudentDue } from '@/types';
import type { VDueBalances, VActivityProgress } from '@/types/database';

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

export interface ActivityStudentAssignment {
  mode: 'all_active' | 'selected';
  selectedStudentIds?: string[];
}

export interface CreateActivityWithAssignmentData extends CreateActivityData {
  student_assignment?: ActivityStudentAssignment;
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

  /**
   * Create an activity AND assign dues to its students in one operation.
   *
   * Fallback transaction strategy: the activity is inserted first, then all
   * student_dues rows are inserted in a single atomic batch. The UNIQUE
   * (student_id, activity_id) constraint on student_dues prevents duplicate
   * assignments. Because a single INSERT is atomic, a constraint violation
   * rolls back the entire batch (no partial dues are created). If the batch
   * fails, the newly created activity is deleted as compensation so the
   * activity is never left behind without its dues.
   *
   * The client-side anon role cannot run a Postgres multi-statement
   * transaction, so this application-level transaction is used. If DB access
   * is available, the equivalent behaviour should be moved into a server-side
   * PostgreSQL function (e.g. create_collection_activity_with_students).
   */
  async createActivityWithAssignment(data: CreateActivityWithAssignmentData) {
    const { name, description, default_amount_due, deadline, is_active, student_assignment } =
      data;

    // 1. Create the activity.
    const activityRes = await supabase
      .from('collection_activities')
      .insert({
        name,
        description: description || null,
        default_amount_due,
        deadline,
        is_active,
      })
      .select()
      .single();

    if (activityRes.error) {
      return { data: null, error: activityRes.error };
    }
    const activity = activityRes.data as CollectionActivity;

    // 2. Determine the applicable students.
    const studentsRes = await this.getApplicableStudents(student_assignment);
    if (studentsRes.error) {
      // Roll back the activity so it never exists without dues.
      await this.deleteActivity(activity.id).catch(() => {
        /* compensation failure is non-fatal to reporting */
      });
      return { data: null, error: studentsRes.error };
    }
    const students = studentsRes.data as Student[];

    if (students.length === 0) {
      await this.deleteActivity(activity.id).catch(() => {});
      return {
        data: null,
        error: new Error('Cannot create an activity with no applicable students.'),
      };
    }

    // 3. Build one due row per applicable student.
    const dueRows = students.map((student) => ({
      student_id: student.id,
      activity_id: activity.id,
      amount_due: default_amount_due,
      is_exempt: false,
    }));

    // 4. Insert all dues in a single atomic batch.
    const duesRes = await supabase
      .from('student_dues')
      .insert(dueRows)
      .select();

    if (duesRes.error) {
      // Compensation: remove the activity (no dues were persisted because the
      // INSERT batch rolled back on constraint violation).
      await this.deleteActivity(activity.id).catch(() => {});
      return { data: null, error: duesRes.error };
    }

    return { data: activity, error: null };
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

  async restoreActivity(id: string) {
    const { data, error } = await supabase
      .from('collection_activities')
      .update({ is_archived: false, is_active: true })
      .eq('id', id)
      .select()
      .single();
    return { data: data as CollectionActivity | null, error };
  }

  async deleteActivity(id: string) {
    const { error } = await supabase.from('collection_activities').delete().eq('id', id);
    return { error };
  }

  // ── Detail helpers ──────────────────────────────────────────────────────

  async getApplicableStudents(assignment?: ActivityStudentAssignment) {
    if (assignment?.mode === 'selected' && assignment.selectedStudentIds?.length) {
      const { data, error } = await supabase
        .from('students')
        .select('*')
        .in('id', assignment.selectedStudentIds)
        .eq('is_archived', false);
      return { data: (data || []) as Student[], error };
    }
    // Default: all active students.
    const { data, error } = await supabase
      .from('students')
      .select('*')
      .eq('is_archived', false);
    return { data: (data || []) as Student[], error };
  }

  async getDuesByActivityId(activityId: string) {
    const { data, error } = await supabase
      .from('student_dues')
      .select('*, student:students(*)')
      .eq('activity_id', activityId)
      .order('student_id');
    return { data: (data || []) as StudentDue[], error };
  }

  async getDueBalancesByActivityId(activityId: string) {
    const { data, error } = await supabase
      .from('v_due_balances')
      .select('*')
      .eq('activity_id', activityId);
    return { data: (data || []) as VDueBalances[], error };
  }

  async getActivityDueSummary(activityId: string) {
    const { data, error } = await supabase
      .from('v_activity_progress')
      .select('*')
      .eq('activity_id', activityId)
      .single();
    return { data: data as VActivityProgress | null, error };
  }

  async getActivityDetail(id: string) {
    const [activityRes, summaryRes, duesRes, balancesRes] = await Promise.all([
      this.getActivity(id),
      this.getActivityDueSummary(id),
      this.getDuesByActivityId(id),
      this.getDueBalancesByActivityId(id),
    ]);

    return {
      activity: activityRes.data,
      summary: summaryRes.data,
      dues: duesRes.data,
      dueBalances: balancesRes.data,
      errors: {
        activity: activityRes.error,
        summary: summaryRes.error,
        dues: duesRes.error,
        dueBalances: balancesRes.error,
      },
    };
  }

  // ── Individual due editing ──────────────────────────────────────────────

  async updateStudentDue(
    id: string,
    updates: Partial<Pick<StudentDue, 'amount_due' | 'is_exempt' | 'exemption_reason'>>,
  ) {
    const { data, error } = await supabase
      .from('student_dues')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    return { data: data as StudentDue | null, error };
  }

  async updateExemption(dueId: string, is_exempt: boolean, exemption_reason: string | null = null) {
    return this.updateStudentDue(dueId, { is_exempt, exemption_reason });
  }

  // ── Roster synchronization ──────────────────────────────────────────────

  async syncRoster(activityId: string) {
    const [existingRes, activityRes] = await Promise.all([
      this.getDuesByActivityId(activityId),
      this.getActivity(activityId),
    ]);

    if (existingRes.error) return { data: 0, error: existingRes.error };
    if (activityRes.error) return { data: 0, error: activityRes.error };

    const existingIds = new Set((existingRes.data || []).map((d) => d.student_id));

    const { data: students, error: studentsError } = await supabase
      .from('students')
      .select('*')
      .eq('is_archived', false);

    if (studentsError) return { data: 0, error: studentsError };

    const missing = students.filter((student) => !existingIds.has(student.id));
    if (missing.length === 0) {
      return { data: 0, added: [], error: null };
    }

    const dueRows = missing.map((student) => ({
      student_id: student.id,
      activity_id: activityId,
      amount_due: activityRes.data?.default_amount_due ?? 0,
      is_exempt: false,
    }));

    const { data: inserted, error: insertError } = await supabase
      .from('student_dues')
      .insert(dueRows)
      .select();

    if (insertError) {
      return { data: 0, error: insertError };
    }

    return { data: inserted?.length ?? 0, added: inserted || [], error: null };
  }
}

export const activitiesService = new ActivitiesService();