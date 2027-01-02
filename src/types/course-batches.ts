/** What marking a batch or a shift complete gave: in the close and shift complete replies. */
export interface CertificatesGiven {
  /** Certificates given now (students who already had one are not counted). */
  issued: number;
  /** Whether they were emailed. */
  sent: boolean;
  /** What was asked: true Save and send, false Save only, null the automatic email switch. */
  send: boolean | null;
}

/** GET /course-batches/{id}/interested/: one lead waiting for this batch. */
export interface BatchInterestedRow {
  id: number;
  lead: number;
  lead_name: string;
  phone: string | null;
  counselor: number | null;
  counselor_name: string | null;
  status_name: string | null;
  start_date: string;
  followup: number | null;
  followup_at: string | null;
  followup_status: string | null;
  added_by_name: string | null;
  added_at: string;
}

export interface BatchInterested {
  batch: number;
  count: number;
  results: BatchInterestedRow[];
}
