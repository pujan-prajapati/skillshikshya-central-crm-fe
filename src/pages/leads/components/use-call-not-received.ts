import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { tomorrowLabel } from "@/lib/quick-times";
import { leadsService } from "@/services/leads.service";

/**
 * One tap: an outbound call nobody picked up, with a follow-up for tomorrow
 * (Sunday when tomorrow is a Saturday). The backend logs it and never changes
 * the lead's status. `record` resolves true once it is saved.
 */
export function useCallNotReceived(lead: { apiId?: number; primaryPhone?: string | null } | null) {
  const qc = useQueryClient();
  const add = useMutation({
    mutationFn: (body: { call_timestamp?: string; phone_number?: string }) =>
      leadsService.callNotReceived(lead?.apiId as number, body),
    onSuccess: () => {
      toast.success(`Recorded, follow-up for ${tomorrowLabel() === "Sunday" ? "Sunday" : "tomorrow"}`);
      void qc.invalidateQueries({ queryKey: ["lead"] });
      void qc.invalidateQueries({ queryKey: ["leads"] });
      void qc.invalidateQueries({ queryKey: ["calls"] });
      void qc.invalidateQueries({ queryKey: ["followups"] });
    },
    onError: (e) => {
      toast.error(apiErrorMessage(e, "Could not record the call"));
      // Someone else may have become the counselor: the next try asks again.
      void qc.invalidateQueries({ queryKey: ["lead"] });
      void qc.invalidateQueries({ queryKey: ["leads"] });
    },
  });

  /** `at`: when the call was (ISO); now when left out. */
  async function record(at?: string): Promise<boolean> {
    if (lead?.apiId == null) return false;
    try {
      await add.mutateAsync({
        ...(at && { call_timestamp: at }),
        ...(lead.primaryPhone && { phone_number: lead.primaryPhone }),
      });
      return true;
    } catch {
      return false; // onError shows the error
    }
  }

  return { record, pending: add.isPending };
}
