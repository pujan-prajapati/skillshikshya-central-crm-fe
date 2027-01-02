import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { automationsService } from "@/services/automations.service";
import type { AutomationBody, AutomationListParams, AutomationRunListParams } from "@/types/automations";

const KEY = ["automations"] as const;

/** All automations, in the order they run. Reading is open to everyone signed in. */
export function useAutomations(params: AutomationListParams = {}, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...KEY, "list", params],
    queryFn: () => automationsService.list(params),
    enabled: enabled && user != null,
    staleTime: 5 * 60_000,
  });
}

/** What the editor needs: step types, limits, channels and variables. */
export function useAutomationOptions(enabled = true) {
  return useQuery({
    queryKey: [...KEY, "options"],
    queryFn: automationsService.options,
    enabled,
    staleTime: 10 * 60_000,
  });
}

/**
 * Add, change, switch on/off, reorder or delete. create and update leave
 * field errors to the caller (they show under the fields and step rows).
 */
export function useSaveAutomation() {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: KEY });
  const create = useMutation({
    mutationFn: (body: AutomationBody) => automationsService.create(body),
    onSuccess: () => {
      toast.success("Automation added");
      refresh();
    },
  });
  const update = useMutation({
    mutationFn: ({ id, ...body }: Partial<AutomationBody> & { id: number }) => automationsService.update(id, body),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: number) => automationsService.remove(id),
    onSuccess: () => {
      toast.success("Automation deleted");
      refresh();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the automation")),
  });
  const reorder = useMutation({
    mutationFn: (ids: number[]) => automationsService.reorder(ids),
    onSuccess: refresh,
    onError: (e) => {
      toast.error(apiErrorMessage(e, "Could not save the order"));
      refresh();
    },
  });
  return { create, update, remove, reorder };
}

/** What automations did for a lead (or a call / follow-up), newest first. */
export function useAutomationRuns(params: AutomationRunListParams, enabled = true) {
  return useQuery({
    queryKey: [...KEY, "runs", params],
    queryFn: () => automationsService.runs(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}
