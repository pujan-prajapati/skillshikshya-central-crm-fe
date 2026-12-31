/** Settings › Automations: "When a call ends with this action or outcome, do these steps." */

export type AutomationTrigger = "action" | "status";

export type AutomationStepType = "followup" | "email" | "sms" | "whatsapp" | "status";

export type FollowupAssignTo = "counselor" | "caller";

/** A follow-up `days` later (at `time`, or any time that day), or `hours` later. */
export interface FollowupStep {
  type: "followup";
  days?: number | null;
  /** "HH:MM"; only with days. null = any time that day. */
  time?: string | null;
  hours?: number | null;
  purpose: string;
  assign_to: FollowupAssignTo;
}

export interface EmailStep {
  type: "email";
  /** A saved email's id. */
  template: number;
}

export interface MessageStep {
  type: "sms" | "whatsapp";
  text: string;
}

export interface StatusStep {
  type: "status";
  status: number;
}

export type AutomationStep = FollowupStep | EmailStep | MessageStep | StatusStep;

export interface Automation {
  id: number;
  name: string;
  is_active: boolean;
  trigger: AutomationTrigger;
  trigger_display: string;
  action: number | null;
  action_name: string | null;
  status: number | null;
  status_name: string | null;
  steps: AutomationStep[];
  position: number;
  created_by_name: string | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface AutomationBody {
  name: string;
  trigger: AutomationTrigger;
  action?: number | null;
  status?: number | null;
  steps: AutomationStep[];
  is_active?: boolean;
}

export interface AutomationListParams {
  trigger?: AutomationTrigger;
  action?: number;
  status?: number;
  is_active?: boolean;
}

interface Choice<T extends string = string> {
  value: T;
  label: string;
}

/** GET /automations/options/: what the editor needs. */
export interface AutomationOptions {
  triggers: Choice<AutomationTrigger>[];
  step_types: Choice<AutomationStepType>[];
  max_steps: number;
  followup: { max_days: number; max_hours: number; assign_to: Choice<FollowupAssignTo>[] };
  channels: Record<"sms" | "whatsapp", { ready: boolean; max_length: number }>;
  variables: { key: string; label: string; group: string; sample: string }[];
}

export type AutomationStepResult = "done" | "skipped" | "failed";

/** What one automation did for one call or follow-up (GET /automation-runs/). */
export interface AutomationRun {
  id: number;
  automation: number | null;
  automation_name: string;
  reason: string;
  lead: number;
  lead_name: string;
  call: number | null;
  followup: number | null;
  steps: {
    type: AutomationStepType;
    result: AutomationStepResult;
    detail: string;
    message?: number;
    email?: number;
    followup?: number;
  }[];
  summary: string;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
}

export interface AutomationRunListParams {
  lead?: number;
  automation?: number;
  call?: number;
  followup?: number;
  page?: number;
  page_size?: number;
}
