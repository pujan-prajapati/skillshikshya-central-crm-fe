import { api } from "@/lib/api";
import type { DuesOwnerResult, SendRemindersResult } from "@/types/reports-api";

/** The Dues page's actions (the figures come from reportsService.whoOwes). */
export const duesService = {
  /** Who chases a batch's dues; null clears it. Needs course.change_coursebatch. */
  async setOwner(batchId: number, user: number | null) {
    const { data } = await api.post<DuesOwnerResult>(`/course-batches/${batchId}/dues-owner/`, { user });
    return data;
  },
  /** The payment reminder email to each of these enrollments (at most 200). Needs lead.change_enrollment. */
  async sendReminders(enrollments: number[]) {
    const { data } = await api.post<SendRemindersResult>("/enrollments/send-reminders/", { enrollments });
    return data;
  },
};
