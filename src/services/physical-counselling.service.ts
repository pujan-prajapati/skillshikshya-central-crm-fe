import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  CounsellingNextBody,
  CounsellingRemarksBody,
  CounsellingSession,
  PhysicalCounsellingParams,
  PhysicalCounsellingRow,
} from "@/types/physical-counselling";

/** Physical counselling sessions: a lead's own, and the page listing every lead with one. */
export const physicalCounsellingService = {
  /** The lead's sessions, newest first (not paginated). */
  async sessions(leadId: number) {
    const { data } = await api.get<CounsellingSession[]>(`/leads/${leadId}/physical-counselling/`);
    return data;
  },
  /** Saves the remarks and turns Visited office on. */
  async add(leadId: number, body: CounsellingRemarksBody) {
    const { data } = await api.post<CounsellingSession>(`/leads/${leadId}/physical-counselling/`, body);
    return data;
  },
  /** "What's next?": the lead's status, action and/or a follow-up. */
  async next(leadId: number, sessionId: number, body: CounsellingNextBody) {
    const { data } = await api.post<CounsellingSession>(
      `/leads/${leadId}/physical-counselling/${sessionId}/next/`,
      body,
    );
    return data;
  },
  async list(params: PhysicalCounsellingParams = {}) {
    const { data } = await api.get<Paginated<PhysicalCounsellingRow>>("/physical-counselling/", { params });
    return data;
  },
};
