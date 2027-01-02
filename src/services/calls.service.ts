import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type { ApiCall, CallsFilters, CallsParams, CallsSummary } from "@/types/calls-api";

/** Drops empty values so they don't reach the query string. */
function clean(params: object) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""),
  );
}

/** Calls across every lead, newest first. */
export const callsService = {
  async list(params: CallsParams) {
    const { data } = await api.get<Paginated<ApiCall>>("/calls/", { params: clean(params) });
    return data;
  },
  async summary(params: CallsFilters) {
    const { data } = await api.get<CallsSummary>("/calls/summary/", { params: clean(params) });
    return data;
  },
  async exportCsv(params: CallsFilters) {
    const response = await api.get<Blob>("/calls/export/", {
      params: clean(params),
      responseType: "blob",
    });
    const disposition = String(response.headers["content-disposition"] ?? "");
    const match = /filename="([^"]+)"/.exec(disposition);
    const today = new Date().toISOString().slice(0, 10);
    return {
      blob: response.data,
      filename: match?.[1] ?? `calls-${today}.csv`,
    };
  },
};
