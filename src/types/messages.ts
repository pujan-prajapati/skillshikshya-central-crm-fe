import type { BulkEmailTargets, SendSkipped, TypedInCheck } from "@/types/email";

/** SMS goes through Easy Service, WhatsApp through Branding Beam; the CRM sends both. */
export type MessageChannel = "sms" | "whatsapp";

export const CHANNEL_LABEL: Record<MessageChannel, string> = { sms: "SMS", whatsapp: "WhatsApp" };

export interface MessageChannelInfo {
  /** The server is set up for it. */
  ready: boolean;
  /** The user has the right (lead.send_sms / lead.send_whatsapp). */
  can_send: boolean;
  /** Characters, counted before variables are filled. */
  max_length: number;
}

/** GET /messages/channels/ */
export interface MessageChannels {
  sms: MessageChannelInfo;
  whatsapp: MessageChannelInfo;
  /** The most people one bulk send takes. */
  bulk_limit: number;
  /** The pause between two messages of a bulk send, in seconds. */
  gap: { default_min: number; default_max: number; floor: number; limit: number };
  /** The server takes delivery reports; show Delivered / Read only when true. */
  delivery_reports: boolean;
}

export type MessageStatus = "queued" | "sending" | "sent" | "failed" | "cancelled";

/** Where a message came from. */
export type MessageSource = "manual" | "bulk" | "automation" | "reminder";

export const SOURCE_LABEL: Record<MessageSource, string> = {
  manual: "Sent by hand",
  bulk: "Bulk send",
  automation: "Automation",
  reminder: "Payment reminder",
};

/** A delivery report: "" none yet, delivered, read (WhatsApp) or failed (not delivered). */
export type MessageDelivery = "" | "delivered" | "read" | "failed";

/** One SMS or WhatsApp message (GET /messages/, POST /leads/{id}/send-message/). */
export interface Message {
  id: number;
  channel: MessageChannel;
  channel_display: string;
  status: MessageStatus;
  status_display: string;
  source: MessageSource;
  source_display: string;
  to_phone: string;
  /** As it went out, variables filled. */
  text: string;
  /** Why it was not sent. */
  error: string;
  /** The provider's raw answer, for checking. */
  response: unknown;
  /** The provider's id for it. */
  provider_id: string;
  /** SMS only, once sent: how many SMS it took and what it cost ("0.60"). */
  parts: number | null;
  cost: string | null;
  delivery: MessageDelivery;
  delivery_display: string;
  delivered_at: string | null;
  read_at: string | null;
  lead: number | null;
  lead_name: string | null;
  /** The bulk send it was part of. */
  batch: number | null;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
  sent_at: string | null;
}

export interface SendMessageBody {
  channel: MessageChannel;
  text: string;
  /** Another number instead of the lead's. */
  to?: string;
  /** The saved text it started from; only counts the use. */
  template?: number;
}

export type BulkMessageTargets = BulkEmailTargets;

export interface BulkMessageBody extends BulkMessageTargets {
  channel: MessageChannel;
  text: string;
  gap_min?: number;
  gap_max?: number;
  dry_run?: boolean;
  template?: number;
  /** Numbers typed in besides the people picked, as typed. */
  extra_numbers?: string;
}

/** POST /leads/bulk-message/ with dry_run. */
export interface BulkMessageCheck {
  channel: MessageChannel;
  ready: boolean;
  sending: number;
  no_phone: { id: number; name: string }[];
  no_lead: { id: number; name: string }[];
  missing: { key: string; label: string; leads: number }[];
  /** The most SMS one person's message takes; null for WhatsApp. */
  sms_parts: number | null;
  gap: { min: number; max: number };
  estimated_seconds: number;
  extra_numbers?: TypedInCheck;
}

export type MessageBatchStatus = "running" | "done" | "cancelled";

/** By hand (bulk), or the daily payment reminders. */
export type MessageBatchSource = "bulk" | "reminder";

/** A bulk send and how far it got (GET /message-batches/{id}/). */
export interface MessageBatch {
  id: number;
  channel: MessageChannel;
  channel_display: string;
  status: MessageBatchStatus;
  status_display: string;
  source: MessageBatchSource;
  source_display: string;
  text: string;
  gap_min: number;
  gap_max: number;
  /** null when finished. */
  next_send_at: string | null;
  /** delivered includes read; both 0 without delivery reports. */
  counts: Record<"total" | "queued" | "sending" | "sent" | "failed" | "cancelled" | "delivered" | "read", number>;
  seconds_left: number;
  can_cancel: boolean;
  /** The people picked who got nothing, kept with the send. */
  skipped: MessageSkipped[];
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
  finished_at: string | null;
}

export type MessageSkipped = SendSkipped;

/** POST /leads/bulk-message/ (sending). */
export interface BulkMessageResult {
  batch: MessageBatch;
  queued: number;
  skipped: MessageSkipped[];
  estimated_seconds: number;
}

export interface MessageListParams {
  lead?: number;
  batch?: number;
  channel?: MessageChannel;
  status?: MessageStatus;
  source?: MessageSource;
  delivery?: MessageDelivery;
  created_by?: number;
  page?: number;
  page_size?: number;
}

export interface MessageBatchListParams {
  mine?: boolean;
  status?: MessageBatchStatus;
  channel?: MessageChannel;
  source?: MessageBatchSource;
  page?: number;
  page_size?: number;
}

/** A saved SMS / WhatsApp text (GET /message-templates/). channel "" is for both. */
export interface MessageTemplate {
  id: number;
  name: string;
  channel: MessageChannel | "";
  channel_display: string;
  text: string;
  /** null for WhatsApp-only texts. */
  sms_parts: number | null;
  use_count: number;
  last_used_at: string | null;
  created_by_name: string | null;
  updated_by_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface MessageTemplateBody {
  name: string;
  channel: MessageChannel | "";
  text: string;
}
