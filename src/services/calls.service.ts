import { api } from "@/lib/api";
import type { Call, CallListParams, CallSummary } from "@/types/calls";
import type { Paginated } from "@/types";

export const callsService = {
  /** GET /api/calls/ — paginated call log. */
  async list(params: CallListParams = {}) {
    const { data } = await api.get<Paginated<Call>>("/calls/", { params });
    return data;
  },

  /** GET /api/calls/summary/ — aggregate call stats for the filtered scope. */
  async summary(params: Record<string, string | number | undefined> = {}) {
    const { data } = await api.get<CallSummary>("/calls/summary/", { params });
    return data;
  },

  /** GET /api/calls/export/ — stream the filtered calls as a CSV file. */
  async export(params: Record<string, string | number | undefined> = {}) {
    const { data } = await api.get<Blob>("/calls/export/", {
      params,
      responseType: "blob",
    });
    return data;
  },
};
