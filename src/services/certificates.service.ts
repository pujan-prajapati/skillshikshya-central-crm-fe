import { api } from "@/lib/api";
import { issueExtrasBody } from "@/lib/certificate-extras";
import type { Paginated } from "@/types";
import type { CourseBatch } from "@/types";
import type { CertificatesGiven } from "@/types/course-batches";
import type {
  Certificate,
  CertificateIssueExtras,
  CertificateListParams,
  CertificateSettings,
  CertificateSettingsForm,
  ChatNoticeOptions,
  ChatTrigger,
  GiveCertificatesOptions,
  GiveCertificatesResult,
} from "@/types/certificates";

async function pdfBlob(id: number) {
  const { data } = await api.get<Blob>(`/certificates/${id}/pdf/`, {
    responseType: "blob",
  });
  return data;
}

export const certificatesService = {
  async list(params: CertificateListParams) {
    const { data } = await api.get<Paginated<Certificate>>("/certificates/", {
      params,
    });
    return data;
  },

  /** Opens the PDF in a new tab; the tab opens first so the browser doesn't block it. */
  async openPdf(id: number) {
    const tab = window.open("", "_blank");
    try {
      const url = URL.createObjectURL(await pdfBlob(id));
      if (tab) tab.location.href = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      throw e;
    }
  },

  /** Prints the PDF from a hidden frame, without leaving the page. */
  async printPdf(id: number) {
    const url = URL.createObjectURL(await pdfBlob(id));
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;width:0;height:0;border:0;right:0;bottom:0";
    frame.src = url;
    frame.onload = () => {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    };
    document.body.appendChild(frame);
    setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 120_000);
  },

  async send(id: number) {
    const { data } = await api.post<{
      detail: string;
      to: string;
      certificate: Certificate;
    }>(`/certificates/${id}/send/`, {});
    return data;
  },

  async give(
    courseBatch: number,
    enrollments: number[],
    { completedOn, earlyReason, send, ...extras }: GiveCertificatesOptions,
  ) {
    const { data } = await api.post<GiveCertificatesResult>("/certificates/give/", {
      course_batch: courseBatch,
      enrollments,
      send,
      ...(completedOn ? { completed_on: completedOn } : {}),
      ...(earlyReason ? { early_reason: earlyReason } : {}),
      ...issueExtrasBody(extras),
    });
    return data;
  },

  /** The Chat notices to offer when giving, and whether this user can choose them. */
  async chatNotices() {
    const { data } = await api.get<ChatNoticeOptions>("/certificates/chat-notices/");
    return data;
  },

  /** Change the notices still on; only send matters after a certificate is given. */
  async setChatNotices(id: number, chatTriggers: ChatTrigger[]) {
    const { data } = await api.patch<Certificate>(`/certificates/${id}/chat-notices/`, {
      chat_triggers: chatTriggers,
    });
    return data;
  },

  /** Permanent delete; emails that sent it stay, unlinked. */
  async remove(id: number) {
    await api.delete(`/certificates/${id}/`);
  },

  async cancel(id: number, reason: string) {
    const { data } = await api.post<Certificate>(`/certificates/${id}/cancel/`, { reason });
    return data;
  },

  /** send: true Save and send, false Save only, left out the automatic Certificate email. */
  async completeShift(
    batchId: number,
    shiftId: number,
    reason: string,
    send?: boolean,
    extras?: CertificateIssueExtras,
  ) {
    const { data } = await api.post<CourseBatch & { certificates?: CertificatesGiven }>(
      `/course-batches/${batchId}/shifts/${shiftId}/complete/`,
      { reason, ...(send === undefined ? {} : { send }), ...issueExtrasBody(extras) },
    );
    return data;
  },

  async reopenShift(batchId: number, shiftId: number, reason: string) {
    const { data } = await api.post<CourseBatch>(`/course-batches/${batchId}/shifts/${shiftId}/reopen/`, { reason });
    return data;
  },

  async getSettings() {
    const { data } = await api.get<CertificateSettings>("/settings/certificate/");
    return data;
  },

  async saveSettings(form: CertificateSettingsForm) {
    const { data } = await api.put<CertificateSettings>("/settings/certificate/", form);
    return data;
  },
};
