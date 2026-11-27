
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string | null;
          role: 'admin' | 'mayor';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name?: string | null;
          role?: 'admin' | 'mayor';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string | null;
          role?: 'admin' | 'mayor';
          updated_at?: string;
        };
      };
      students: {
        Row: {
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
        };
        Insert: {
          id?: string;
          student_number?: number | null;
          last_name: string;
          first_name: string;
          middle_name?: string | null;
          classification: 'regular' | 'irregular';
          course_year?: string | null;
          notes?: string | null;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_number?: number | null;
          last_name?: string;
          first_name?: string;
          middle_name?: string | null;
          classification?: 'regular' | 'irregular';
          course_year?: string | null;
          notes?: string | null;
          is_archived?: boolean;
          updated_at?: string;
        };
      };
      collection_activities: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          default_amount_due: number;
          deadline: string | null;
          is_active: boolean;
          is_archived: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          description?: string | null;
          default_amount_due: number;
          deadline?: string | null;
          is_active?: boolean;
          is_archived?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          description?: string | null;
          default_amount_due?: number;
          deadline?: string | null;
          is_active?: boolean;
          is_archived?: boolean;
          updated_at?: string;
        };
      };
      student_dues: {
        Row: {
          id: string;
          student_id: string;
          activity_id: string;
          amount_due: number;
          is_exempt: boolean;
          exemption_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          student_id: string;
          activity_id: string;
          amount_due: number;
          is_exempt?: boolean;
          exemption_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          student_id?: string;
          activity_id?: string;
          amount_due?: number;
          is_exempt?: boolean;
          exemption_reason?: string | null;
          updated_at?: string;
        };
      };
      payments: {
        Row: {
          id: string;
          student_due_id: string;
          amount: number;
          payment_method: 'cash' | 'gcash' | 'bank_transfer' | 'other';
          reference_number: string | null;
          notes: string | null;
          payment_date: string;
          created_at: string;
          updated_at: string;
          is_reversed: boolean;
          reversed_at: string | null;
          reversal_reason: string | null;
          recorded_by: string;
        };
        Insert: {
          id?: string;
          student_due_id: string;
          amount: number;
          payment_method: 'cash' | 'gcash' | 'bank_transfer' | 'other';
          reference_number?: string | null;
          notes?: string | null;
          payment_date: string;
          created_at?: string;
          updated_at?: string;
          is_reversed?: boolean;
          reversed_at?: string | null;
          reversal_reason?: string | null;
          recorded_by?: string;
        };
        Update: {
          id?: string;
          student_due_id?: string;
          amount?: number;
          payment_method?: 'cash' | 'gcash' | 'bank_transfer' | 'other';
          reference_number?: string | null;
          notes?: string | null;
          payment_date?: string;
          updated_at?: string;
          is_reversed?: boolean;
          reversed_at?: string | null;
          reversal_reason?: string | null;
          recorded_by?: string;
        };
      };
      payment_reversals: {
        Row: {
          id: string;
          payment_id: string;
          reason: string;
          reversed_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          payment_id: string;
          reason: string;
          reversed_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          payment_id?: string;
          reason?: string;
          reversed_by?: string;
        };
      };
      audit_logs: {
        Row: {
          id: string;
          user_id: string;
          action: string;
          entity_type: string;
          entity_id: string;
          old_data: Record<string, unknown> | null;
          new_data: Record<string, unknown> | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          action: string;
          entity_type: string;
          entity_id: string;
          old_data?: Record<string, unknown> | null;
          new_data?: Record<string, unknown> | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          action?: string;
          entity_type?: string;
          entity_id?: string;
          old_data?: Record<string, unknown> | null;
          new_data?: Record<string, unknown> | null;
        };
      };
    };
  };
};

// Database view row shapes (mirrors public.v_* views; read-only aggregates).
export type VDueBalances = {
  student_due_id: string;
  student_id: string;
  activity_id: string;
  amount_due: number;
  total_paid: number;
  balance: number;
  payment_status: 'unpaid' | 'partial' | 'paid' | 'exempt';
};

export type VActivityProgress = {
  activity_id: string;
  total_students: number;
  total_due: number;
  total_collected: number;
  total_remaining: number;
  paid_count: number;
  partial_count: number;
  unpaid_count: number;
  exempt_count: number;
};

export type VStudentTotals = {
  student_id: string;
  total_due: number;
  total_paid: number;
  total_balance: number;
  paid_count: number;
  partial_count: number;
  unpaid_count: number;
  exempt_count: number;
};
