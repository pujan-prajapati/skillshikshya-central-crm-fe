/** Physical (in-person) counselling at the office: `/api/leads/{id}/physical-counselling/`. */
export interface CounsellingSession {
  id: number;
  lead: number;
  remarks: string;
  session_at: string;
  counselled_by: number | null;
  counselled_by_name: string | null;
  status_after: number | null;
  status_after_name: string | null;
  action_after: number | null;
  action_after_name: string | null;
  followup: number | null;
  followup_at: string | null;
  created_at: string;
}

/** Saving the remarks turns Visited office on. `session_at` defaults to now. */
export interface CounsellingRemarksBody {
  remarks: string;
  session_at?: string;
}

/** "What's next?" after the remarks: any of status, action and follow-up. */
export interface CounsellingNextBody {
  status?: number | null;
  action?: number | null;
  followup_at?: string | null;
  purpose?: string;
}

/** A row of the Physical counselling page: a lead with at least one session. */
export interface PhysicalCounsellingRow {
  lead: number;
  lead_name: string;
  phone: string | null;
  primary_course: number | null;
  course_name: string | null;
  assigned_counselor: number | null;
  counselor_name: string | null;
  status: number | null;
  status_name: string | null;
  status_color: string | null;
  action: number | null;
  action_name: string | null;
  is_converted: boolean;
  visited_office: boolean;
  sessions_count: number;
  last_session: number | null;
  last_session_at: string | null;
  last_remarks: string | null;
  last_counselled_by_name: string | null;
}

export interface PhysicalCounsellingParams {
  page?: number;
  page_size?: number;
  search?: string;
  from_date?: string;
  to_date?: string;
  counselled_by?: number;
  assigned_counselor?: number;
  primary_course?: number;
  status?: number;
  action?: number;
  ordering?: "-last_session_at" | "last_session_at" | "-sessions_count" | "sessions_count";
}
