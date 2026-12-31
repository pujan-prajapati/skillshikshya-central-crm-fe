/**
 * Calls module types — see lead_app_calls_api_guide.md §Global Call Log.
 */

export interface Call {
  id: number;
  lead: number;
  lead_name: string;
  lead_reference_number: string;
  call_timestamp: string;
  direction: "inbound" | "outbound";
  caller: string;
  phone_number: string;
  duration_seconds: number;
  duration_formatted: string;
  outcome: string | null;
  notes: string | null;
  recording_url: string | null;
  next_followup_at: string | null;
  next_action: string | null;
  branch: number | null;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
}

export interface CallListResponse {
  count: number;
  next: string | null;
  previous: string | null;
  results: Call[];
}

export interface CallSummary {
  total_calls: number;
  inbound: number;
  outbound: number;
  total_seconds: number;
  total_formatted: string;
  avg_seconds: number;
  connected_calls: number;
  connect_rate: number;
  by_day: CallSummaryDay[];
  by_user: CallSummaryUser[];
}

export interface CallSummaryDay {
  date: string;
  calls: number;
  seconds: number;
}

export interface CallSummaryUser {
  user_id: number | null;
  name: string;
  calls: number;
  seconds: number;
}

export interface CallListParams {
  page?: number;
  page_size?: number;
  search?: string;
  direction?: string;
  created_by?: number;
  branch_id?: number;
  call_timestamp__gte?: string;
  call_timestamp__lte?: string;
  ordering?: string;
}
