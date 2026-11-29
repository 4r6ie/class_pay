export type StudentClassification = 'regular' | 'irregular';

export interface Student {
  id: string;
  student_number: number | null;
  last_name: string;
  first_name: string;
  middle_name: string | null;
  classification: StudentClassification;
  course_year: string | null;
  notes: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface CollectionActivity {
  id: string;
  name: string;
  description: string | null;
  default_amount_due: number; // in centavos
  deadline: string | null;
  is_active: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudentDue {
  id: string;
  student_id: string;
  activity_id: string;
  amount_due: number; // in centavos
  is_exempt: boolean;
  exemption_reason: string | null;
  created_at: string;
  updated_at: string;
  // Relations
  student?: Student;
  activity?: CollectionActivity;
}

export interface Payment {
  id: string;
  student_due_id: string;
  amount: number; // in centavos
  payment_method: 'cash' | 'gcash' | 'bank_transfer' | 'other';
  reference_number: string | null;
  notes: string | null;
  payment_date: string;
  created_at: string;
  updated_at: string;
  is_reversed: boolean;
  reversed_at: string | null;
  reversal_reason: string | null;
  recorded_by?: string; // Recorded by user id (Step 7 receipt)
  // Relations
  student_due?: StudentDue;
}

export interface PaymentReversal {
  id: string;
  payment_id: string;
  reason: string;
  reversed_by: string;
  created_at: string;
  // Relations
  payment?: Payment;
}

export interface AuditLog {
  id: string;
  user_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
}

export interface UserProfile {
  id: string;
  email: string;
  full_name: string | null;
  role: 'admin' | 'mayor';
  created_at: string;
  updated_at: string;
}

export interface ActivityProgress {
  activity_id: string;
  activity_name: string;
  total_students: number;
  total_due: number;
  total_collected: number;
  total_remaining: number;
  paid_count: number;
  partial_count: number;
  unpaid_count: number;
  exempt_count: number;
  progress_percentage: number;
}

export interface MonthlyPaymentTotal {
  month: string;
  collected: number;
  payment_count: number;
}

export interface OutstandingBalance {
  student_id: string;
  student_name: string;
  activity_name: string;
  balance: number;
  amount_due: number;
  total_paid: number;
}

export interface DashboardStats {
  total_active_students: number;
  total_collection_activities: number;
  total_amount_due: number;
  total_amount_collected: number;
  total_remaining_balance: number;
  paid_students: number;
  partially_paid_students: number;
  unpaid_students: number;
  exempt_students: number;
  recent_transactions: PaymentWithRelations[];
  activity_progress: ActivityProgress[];
  monthly_payment_totals: MonthlyPaymentTotal[];
  top_outstanding_balances: OutstandingBalance[];
}

export interface PaymentStatus {
  status: 'unpaid' | 'partial' | 'paid' | 'exempt';
  amount_due: number;
  amount_paid: number;
  remaining_balance: number;
}

export interface StudentDueWithRelations extends StudentDue {
  student: Student;
  activity: CollectionActivity;
}

export type PaymentWithRelations = Omit<Payment, 'student_due'> & {
  student_due: StudentDueWithRelations | null;
};

export interface StudentWithDues extends Student {
  dues: (StudentDue & { activity: CollectionActivity; payment_status: PaymentStatus })[];
}

export interface ActivityWithDues extends CollectionActivity {
  dues: (StudentDue & { student: Student; payment_status: PaymentStatus })[];
}

export type PaymentMethod = 'cash' | 'gcash' | 'bank_transfer' | 'other';

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'cash', label: 'Cash' },
  { value: 'gcash', label: 'GCash' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'other', label: 'Other' },
];

export const STUDENT_CLASSIFICATIONS: { value: StudentClassification; label: string }[] = [
  { value: 'regular', label: 'Regular' },
  { value: 'irregular', label: 'Irregular' },
];

// ── Student management ──────────────────────────────────────────────

export type SortField = 'last_name' | 'first_name' | 'student_number' | 'classification' | 'created_at';
export type StudentClassificationFilter = 'all' | 'regular' | 'irregular';
export type StudentArchiveFilter = 'all' | 'active' | 'archived';

export interface StudentSearchFilters {
  query: string;
  classification: StudentClassificationFilter;
  isArchived: StudentArchiveFilter;
}

export interface StudentPagination {
  page: number;
  pageSize: number;
  total: number;
}

export interface StudentFormValues {
  last_name: string;
  first_name: string;
  middle_name: string;
  student_number: string;
  classification: StudentClassification;
  course_year: string;
}

export interface ColumnMapping {
  lastName?: number;
  firstName?: number;
  middleName?: number;
  studentNumber?: number;
  classification?: number;
  courseYear?: number;
  notes?: number;
}

export interface BulkImportRow {
  last_name: string;
  first_name: string;
  middle_name: string;
  student_number: string;
  classification: StudentClassification;
  course_year: string;
  notes: string;
}

export interface BulkImportResult {
  total: number;
  success: number;
  failed: number;
  rows: Array<{ row: BulkImportRow; errors: string[] }>;
}