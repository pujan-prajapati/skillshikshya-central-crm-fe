import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  Automation,
  AutomationBody,
  AutomationListParams,
  AutomationOptions,
  AutomationRun,
  AutomationRunListParams,
} from "@/types/automations";

/** Settings › Automations. The backend runs them when a call is saved; the browser never does. */
export const automationsService = {
  async list(params: AutomationListParams = {}) {
    const { data } = await api.get<Automation[]>("/automations/", { params });
    return data;
  },

  async options() {
    const { data } = await api.get<AutomationOptions>("/automations/options/");
    return data;
  },

  async create(body: AutomationBody) {
    const { data } = await api.post<Automation>("/automations/", body);
    return data;
  },

  async update(id: number, body: Partial<AutomationBody>) {
    const { data } = await api.patch<Automation>(`/automations/${id}/`, body);
    return data;
  },

  async remove(id: number) {
    await api.delete(`/automations/${id}/`);
  },

  /** The order they run in; returns the whole list. */
  async reorder(ids: number[]) {
    const { data } = await api.post<Automation[]>("/automations/reorder/", { ids });
    return data;
  },

  async runs(params: AutomationRunListParams) {
    const { data } = await api.get<Paginated<AutomationRun>>("/automation-runs/", { params });
    return data;
  },
};
