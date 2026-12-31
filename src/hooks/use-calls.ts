import {
  keepPreviousData,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { callsService } from "@/services/calls.service";
import type { CallListParams } from "@/types/calls";

/** Paginated call log, keyed on ["calls", ...] like the other resources. */
export function useCalls(params: CallListParams) {
  return useQuery({
    queryKey: ["calls", "list", params],
    queryFn: () => callsService.list(params),
    placeholderData: keepPreviousData,
  });
}

/** Aggregate call stats for the current filter scope. */
export function useCallSummary(params: Record<string, string | number | undefined>) {
  return useQuery({
    queryKey: ["calls", "summary", params],
    queryFn: () => callsService.summary(params),
    placeholderData: keepPreviousData,
  });
}

/** Download the filtered calls as a CSV file via an object URL. */
export function useExportCalls() {
  return useMutation({
    mutationFn: async (params: Record<string, string | number | undefined>) => {
      const blob = await callsService.export(params);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `calls-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
    onSuccess: () => toast.success("Calls exported"),
    onError: (e) => toast.error(apiErrorMessage(e, "Export failed")),
  });
}
