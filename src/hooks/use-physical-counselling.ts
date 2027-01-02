import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { physicalCounsellingService } from "@/services/physical-counselling.service";
import type {
  CounsellingNextBody,
  CounsellingRemarksBody,
  PhysicalCounsellingParams,
} from "@/types/physical-counselling";

/** A session changes the lead (Visited office, status, action), its timeline and follow-ups. */
function useInvalidateCounselling() {
  const qc = useQueryClient();
  return () => {
    for (const key of ["physical-counselling", "lead", "leads", "followups"]) {
      void qc.invalidateQueries({ queryKey: [key] });
    }
  };
}

/** The lead's sessions, newest first. */
export function useLeadCounselling(leadId: number | null | undefined) {
  return useQuery({
    queryKey: ["physical-counselling", "lead", leadId],
    queryFn: () => physicalCounsellingService.sessions(leadId as number),
    enabled: leadId != null,
  });
}

/** The Physical counselling page: leads with a session, newest session first. */
export function usePhysicalCounselling(params: PhysicalCounsellingParams) {
  return useQuery({
    queryKey: ["physical-counselling", "list", params],
    queryFn: () => physicalCounsellingService.list(params),
    placeholderData: keepPreviousData,
  });
}

/**
 * Saves the session's remarks; the backend turns Visited office on.
 * Errors are left to the caller (the dialog shows them under the remarks).
 */
export function useAddCounselling() {
  const invalidate = useInvalidateCounselling();
  return useMutation({
    mutationFn: ({ leadId, body }: { leadId: number; body: CounsellingRemarksBody }) =>
      physicalCounsellingService.add(leadId, body),
    onSuccess: () => {
      toast.success("Physical counselling saved");
      invalidate();
    },
  });
}

/** "What's next?" after a session. */
export function useCounsellingNext() {
  const invalidate = useInvalidateCounselling();
  return useMutation({
    mutationFn: ({ leadId, sessionId, body }: { leadId: number; sessionId: number; body: CounsellingNextBody }) =>
      physicalCounsellingService.next(leadId, sessionId, body),
    onSuccess: () => {
      toast.success("Next step saved");
      invalidate();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the next step")),
  });
}
