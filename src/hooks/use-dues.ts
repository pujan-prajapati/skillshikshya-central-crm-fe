import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { duesService } from "@/services/dues.service";
import { leadsService } from "@/services/leads.service";

export function useSetDuesOwner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ batchId, user }: { batchId: number; user: number | null }) => duesService.setOwner(batchId, user),
    onSuccess: (res) => {
      toast.success(res.dues_owner_name ? `${res.dues_owner_name} chases this batch's dues` : "Dues owner cleared");
      void qc.invalidateQueries({ queryKey: ["reports", "who-owes"] });
      void qc.invalidateQueries({ queryKey: ["course-batches"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not set the dues owner")),
  });
}

/** Many reminders at once; the caller shows who got one and who was skipped. */
export function useSendReminders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (enrollments: number[]) => duesService.sendReminders(enrollments),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["lead"] }),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not send the reminders")),
  });
}

/** One reminder, from a Dues row (its lead and enrollment). */
export function useSendDueReminder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ lead, enrollment }: { lead: number; enrollment: number }) =>
      leadsService.sendReminder(lead, enrollment),
    onSuccess: (res) => {
      toast.success("Reminder sent", { description: res.to });
      void qc.invalidateQueries({ queryKey: ["lead"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not send the reminder")),
  });
}
