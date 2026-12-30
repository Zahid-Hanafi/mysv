export type UserRole = 'sv' | 'worker'
export type ShiftStatus = 'scheduled' | 'completed' | 'cancelled'
export type LeaveStatus = 'pending' | 'approved' | 'rejected'
export type CorrectionStatus = 'none' | 'pending' | 'approved' | 'rejected'

export interface User {
  id: string
  name: string
  email: string
  phone: string
  role: UserRole
  sv_id: string | null
  branch_id: string | null
  is_active: boolean
  created_at: string
  branch?: Branch
  branch_name?: string
}

export interface Branch {
  id: string
  sv_id: string
  name: string
  latitude: number
  longitude: number
  geofence_radius_meters: number
  created_at: string
}

export interface Shift {
  id: string
  worker_id: string
  sv_id: string
  branch_id: string
  start_at: string        // TIMESTAMPTZ stored as ISO string
  end_at: string          // TIMESTAMPTZ stored as ISO string
  status: ShiftStatus
  created_at: string
  // Joined relations
  worker?: User
  branch?: Branch
  sv?: User
}

export interface AttendanceVerificationMeta {
  v: 2
  in_addr?: string | null
  out_addr?: string | null
  in_photo?: string | null
  out_photo?: string | null
  in_remark?: string | null
  out_remark?: string | null
  legacy_reason?: string | null
  is_late?: boolean
  late_min?: number
  is_early_out?: boolean
  early_out_min?: number
  in_suspicious?: boolean
  out_suspicious?: boolean
  flag_reasons?: string[]
  sv_note?: string | null
  reviewed_at?: string | null
  reviewed_by?: string | null
}

export interface AttendanceLog {
  id: string
  shift_id: string
  worker_id: string
  clock_in_time: string | null
  clock_in_lat: number | null
  clock_in_lng: number | null
  clock_in_accuracy_m: number | null
  clock_in_distance_m: number | null
  clock_in_within_radius: boolean | null
  clock_out_time: string | null
  clock_out_lat: number | null
  clock_out_lng: number | null
  clock_out_accuracy_m: number | null
  clock_out_distance_m: number | null
  clock_out_within_radius: boolean | null
  flagged_for_review: boolean
  correction_reason: string | null
  correction_status: CorrectionStatus
  created_at: string
  // Optional extended native columns (from migration 003)
  clock_in_address?: string | null
  clock_out_address?: string | null
  clock_in_photo_url?: string | null
  clock_out_photo_url?: string | null
  clock_in_remark?: string | null
  clock_out_remark?: string | null
  is_late?: boolean | null
  late_minutes?: number | null
  is_early_out?: boolean | null
  early_out_minutes?: number | null
  sv_review_note?: string | null
  reviewed_at?: string | null
  // Joined relations
  shift?: Shift
  worker?: User
}

export interface LeaveRequest {
  id: string
  worker_id: string
  sv_id: string
  start_date: string      // DATE as YYYY-MM-DD
  end_date: string        // DATE as YYYY-MM-DD
  reason: string
  rejection_reason?: string | null
  status: LeaveStatus
  created_at: string
  reviewed_at: string | null
  // Joined relations
  worker?: User
}

export interface Payslip {
  id: string
  worker_id: string
  uploaded_by: string
  pay_period: string      // YYYY-MM format
  file_url: string
  uploaded_at: string
  // Joined relations
  worker?: User
}

export interface Announcement {
  id: string
  sv_id: string
  title: string
  content: string
  pinned: boolean
  created_at: string
}

export type TaskCategory = 'stock_take' | 'transfer_out' | 'restock' | 'cleaning' | 'maintenance' | 'inspection' | 'general'
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'
export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled'

export interface Task {
  id: string
  sv_id: string
  branch_id: string
  assigned_to: string | null // NULL means whole branch
  title: string
  description?: string | null
  category: TaskCategory
  priority: TaskPriority
  status: TaskStatus
  due_date?: string | null
  completed_at?: string | null
  completed_by?: string | null
  notes?: string | null
  created_at: string
  updated_at: string
  // Joined relations
  branch?: Branch
  assigned_worker?: User | null
  completed_by_worker?: User | null
}

// RPC / API response types
export interface ClockInOutResponse {
  success: boolean
  action: 'clock_in' | 'clock_out'
  within_radius: boolean
  flagged?: boolean
  is_late?: boolean
  late_minutes?: number
  is_early_out?: boolean
  early_out_minutes?: number
  worked_minutes?: number
  suspicious_gps?: boolean
  distance_m: number
  allowed_radius_m: number
  timestamp: string
  address?: string | null
  message: string
}

export interface ReviewLeaveResponse {
  success: boolean
  decision: 'approved' | 'rejected'
  cancelled_shifts_count: number
}

export interface ReviewCorrectionResponse {
  success: boolean
  status: 'approved' | 'rejected'
}
