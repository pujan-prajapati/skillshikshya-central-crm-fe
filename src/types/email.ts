/** Emails to leads: saved templates, {{variables}}, previews and sends. */

export interface EmailTemplate {
  id: number;
  name: string;
  subject: string;
  /** Cleaned HTML; variables are written {{key}}. */
  body: string;
  use_count: number;
  last_used_at: string | null;
  created_by_name: string | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmailTemplatePayload {
  name: string;
  subject: string;
  body: string;
}

export interface EmailVariable {
  key: string;
  label: string;
  group: "Lead" | "Counselor" | "Me" | "Other" | string;
  sample: string;
}

export interface EmailText {
  subject: string;
  body: string;
  /** The template it started from, counted as used. */
  template?: number | null;
}

export interface EmailPreview {
  subject: string;
  /** The whole email, for an iframe. */
  html: string;
  /** Variables used that this lead has no value for (left blank). */
  missing: { key: string; label: string }[];
  /** {{keys}} that are not variables. */
  unknown: string[];
  /** Every variable's value for this lead (example values with no lead). */
  values: Record<string, string>;
  to: string;
}

/**
 * Who a bulk email goes to. Each student or enrollment means its lead, and a
 * person picked twice gets one email. At least one list, at most 200 people.
 */
export interface BulkEmailTargets {
  leads?: number[];
  students?: number[];
  enrollments?: number[];
}

/**
 * Addresses or numbers typed in besides the people picked ("Also send to"),
 * as a bulk send's dry run reads them.
 */
export interface TypedInCheck {
  /** Will get it, as the server sends it (emails lower case, numbers 98… / +977…). */
  sending: string[];
  /** Typed, but already one of the people picked. */
  already_picked: number;
  /** Not an address / number: fix before sending. */
  invalid: string[];
  /** Variables that come out blank for the typed-in ones (labels). */
  blank: string[];
}

export interface BulkEmailCheck {
  /** People with an address, plus the typed-in addresses. */
  sending: number;
  no_email: { id: number; name: string }[];
  /** Students with no lead: they can't be emailed from here. */
  no_lead?: { id: number; name: string }[];
  missing: { key: string; label: string; leads: number }[];
  extra_emails?: TypedInCheck;
}

/** The bulk email's body: who, the text, and addresses typed in besides them. */
export type BulkEmailBody = EmailText &
  BulkEmailTargets & {
    /** As typed: commas, semicolons, spaces or new lines between. */
    extra_emails?: string;
  };

/** Someone picked who got nothing. `student` is set on students with no lead. */
export interface SendSkipped {
  id: number;
  name: string;
  reason: string;
  student?: boolean;
}

export interface BulkEmailResult {
  /** Including the typed-in addresses. */
  sent: number;
  skipped: SendSkipped[];
  /** The send, kept with its history; null when nobody had an address. */
  batch: EmailBatch | null;
}

export type EmailBatchStatus = "sending" | "done";

/** One bulk email, kept as one send (GET /email-batches/{id}/). */
export interface EmailBatch {
  id: number;
  subject: string;
  /** As written, with {{variables}}. */
  body: string;
  template: number | null;
  template_name: string | null;
  status: EmailBatchStatus;
  status_display: string;
  /** not_sent counts the `skipped` emails (emails switched off for the workspace). */
  counts: Record<"total" | "queued" | "sent" | "failed" | "not_sent" | "typed_in", number>;
  extra_emails: string[];
  skipped: SendSkipped[];
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
  /** When the last email went; null while sending. */
  finished_at: string | null;
}

export type BatchEmailStatus = "queued" | "sent" | "failed" | "skipped";

/** One email of a bulk send (GET /email-batches/{id}/emails/). */
export interface BatchEmail {
  id: number;
  to_email: string;
  lead: number | null;
  lead_name: string | null;
  /** An address typed in, not one of the people picked. */
  typed_in: boolean;
  status: BatchEmailStatus;
  status_display: string;
  error: string;
  subject: string;
  created_at: string;
  sent_at: string | null;
}

export interface EmailBatchListParams {
  mine?: boolean;
  created_by?: number;
  page?: number;
  page_size?: number;
}

export interface SentEmail {
  id: number;
  subject: string;
  to_email: string;
  reply_to: string;
  status: "queued" | "sent" | "failed" | "skipped";
  status_display: string;
  error: string;
  created_at: string;
  sent_at: string | null;
  by: string | null;
  body_html: string;
}

/** Email templates › Automatic: emails the CRM sends by itself. */
export interface AutoEmailWords {
  subject: string;
  /** HTML, above the details. */
  message: string;
  /** HTML, under the details. */
  closing: string;
  signoff: string;
}

export interface AutoEmail extends AutoEmailWords {
  kind: string;
  label: string;
  /** Lead, Student or Counselor. */
  to: string;
  when: string;
  enabled: boolean;
  /** Payment reminder only: when each step goes out, and how. */
  reminder: ReminderSettings | null;
  can_turn_off: boolean;
  /** False when the words are fixed (only on/off and CC). */
  words: boolean;
  has_cc: boolean;
  cc: string[];
  built_in: AutoEmailWords;
  changed: boolean;
  variables: { key: string; label: string; sample: string }[];
  updated_at: string | null;
  updated_by_name: string;
}

export interface ReminderDays {
  /** Email this many days before a due date. */
  days_before: number;
  /** Overdue email this many days after it. */
  late_days: number;
  /** Call follow-up for the counselor this many days after it. */
  call_days: number;
}

/** A reminder step that can also go by SMS / WhatsApp (the call step never does). */
export type ReminderMessageStep = "before_due" | "due_today" | "late";

/** What the payment reminder sends besides the days: email, SMS and WhatsApp. */
export interface ReminderChannels {
  email_on: boolean;
  sms_on: boolean;
  whatsapp_on: boolean;
  /** Which steps also go by SMS / WhatsApp. */
  message_steps: ReminderMessageStep[];
  sms_text: string;
  whatsapp_text: string;
}

export interface ReminderSettings extends ReminderDays, ReminderChannels {
  built_in_sms_text: string;
  built_in_whatsapp_text: string;
  /** false: the server can't send on it yet. */
  sms_ready: boolean;
  whatsapp_ready: boolean;
  /** The only variables the reminder SMS / WhatsApp may use. */
  message_variables: { key: string; label: string; sample: string }[];
}

export type AutoEmailSave = Partial<AutoEmailWords> &
  Partial<ReminderDays> &
  Partial<ReminderChannels> & { enabled?: boolean; cc?: string[] };

export interface EmailSocial {
  network: string;
  url: string;
  /** Blank: the network's own icon. */
  icon: string;
}

/** Email templates › Design: the look of every email. */
export interface EmailDesign {
  logo_url: string;
  brand_color: string;
  socials: EmailSocial[];
  help_phones: string[];
  help_email: string;
  contact_email: string;
  signoff: string;
  copyright_name: string;
  credit_name: string;
  credit_url: string;
  counselling_url: string;
  note_icon_url: string;
  teams_setup_url: string;
  vscode_guide_url: string;
  code_of_conduct_url: string;
  signature_on: boolean;
  signature_name: string;
  signature_title: string;
  signature_phone: string;
  signature_email: string;
  signature_address: string;
  signature_website: string;
  signature_photo_url: string;
}

export interface EmailDesignInfo extends EmailDesign {
  networks: { network: string; label: string; icon: string }[];
  saved: boolean;
  /** Name of the workspace whose design this one uses. */
  shared_from: string;
  updated_at: string | null;
  updated_by_name: string;
}

export interface AutoEmailPreview {
  subject: string;
  html: string;
}

export interface AutoEmailTest {
  ok: boolean;
  to: string;
  error: string;
}
