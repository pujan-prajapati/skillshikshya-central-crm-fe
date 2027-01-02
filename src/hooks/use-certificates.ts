import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { completedToast } from "@/lib/certificates-toast";
import { certificatesService } from "@/services/certificates.service";
import type {
  CertificateIssueExtras,
  CertificateListParams,
  CertificateSettingsForm,
  ChatTrigger,
  GiveCertificatesOptions,
} from "@/types/certificates";
import type { CertificatesGiven } from "@/types/course-batches";

export function useCertificates(params: CertificateListParams, enabled = true) {
  return useQuery({
    queryKey: ["certificates", params],
    queryFn: () => certificatesService.list({ page_size: 200, ...params }),
    enabled,
    placeholderData: keepPreviousData,
  });
}

function refreshAfterChange(qc: ReturnType<typeof useQueryClient>) {
  for (const key of ["certificates", "lead", "enrollments"]) void qc.invalidateQueries({ queryKey: [key] });
}

/** Give certificates to students sitting in a batch: saved only, or saved and emailed. */
export function useGiveCertificates() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      courseBatch,
      enrollments,
      ...options
    }: {
      courseBatch: number;
      enrollments: number[];
    } & GiveCertificatesOptions) => certificatesService.give(courseBatch, enrollments, options),
    onSuccess: (data, vars) => {
      const n = data.given.length;
      const what = n === 1 ? "1 certificate" : `${n} certificates`;
      toast.success(vars.send ? `${what} saved and sent` : `${what} saved`, {
        description: data.had ? `${data.had} already had one` : undefined,
      });
      refreshAfterChange(qc);
    },
    onError: (e) => {
      toast.error(apiErrorMessage(e, "Could not give the certificates"));
      refetchTemplatesOnError(qc, e);
    },
  });
}

/** A template that was turned off or removed after the dialog loaded: refetch the picker. */
export function refetchTemplatesOnError(qc: ReturnType<typeof useQueryClient>, e: unknown) {
  if (/certificate template/i.test(apiErrorMessage(e, ""))) {
    void qc.invalidateQueries({ queryKey: ["certificate-templates"] });
  }
}

/** The Chat notices to offer when giving; fetched once a session. */
export function useChatNoticeOptions(enabled = true) {
  return useQuery({
    queryKey: ["certificates", "chat-notices"],
    queryFn: () => certificatesService.chatNotices(),
    enabled,
    staleTime: Infinity,
  });
}

export function useSetCertificateChatNotices() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, chatTriggers }: { id: number; chatTriggers: ChatTrigger[] }) =>
      certificatesService.setChatNotices(id, chatTriggers),
    onSuccess: () => {
      toast.success("Chat notices saved");
      refreshAfterChange(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not save the Chat notices")),
  });
}

/** Delete a certificate for good. */
export function useDeleteCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => certificatesService.remove(id),
    onSuccess: () => {
      toast.success("Certificate deleted");
      refreshAfterChange(qc);
      void qc.invalidateQueries({ queryKey: ["course-batches"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the certificate")),
  });
}

export function useCancelCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => certificatesService.cancel(id, reason),
    onSuccess: () => {
      toast.success("Certificate cancelled");
      refreshAfterChange(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not cancel the certificate")),
  });
}

export function useSendCertificate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => certificatesService.send(id),
    onSuccess: (data) => {
      toast.success("Certificate sent", { description: data.to });
      refreshAfterChange(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not send the certificate")),
  });
}

export function usePrintCertificate() {
  return useMutation({
    mutationFn: (id: number) => certificatesService.printPdf(id),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not print the certificate")),
  });
}

export function useOpenCertificate() {
  return useMutation({
    mutationFn: (id: number) => certificatesService.openPdf(id),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not open the certificate")),
  });
}

/** Mark a shift complete, or reopen it. */
export function useShiftCompletion() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: ({
      batchId,
      shiftId,
      action,
      reason,
      send,
      extras,
    }: {
      batchId: number;
      shiftId: number;
      action: "complete" | "reopen";
      reason: string;
      /** Complete only: true Save and send, false Save only. */
      send?: boolean;
      /** Complete only: the template and Chat notices. */
      extras?: CertificateIssueExtras;
    }) =>
      action === "complete"
        ? certificatesService.completeShift(batchId, shiftId, reason, send, extras)
        : certificatesService.reopenShift(batchId, shiftId, reason),
    onSuccess: (data, vars) => {
      if (vars.action === "complete") {
        const given = (data as { certificates?: CertificatesGiven }).certificates;
        completedToast("Shift", given, () => navigate(`/batches/${vars.batchId}?tab=certificates`));
      } else toast.success("Shift reopened");
      for (const key of ["course-batches", "certificates", "lead", "enrollments", "teams"]) {
        void qc.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (e) => {
      toast.error(apiErrorMessage(e, "Could not change the shift"));
      refetchTemplatesOnError(qc, e);
    },
  });
}

const SETTINGS_KEY = ["settings", "certificate"];

export function useCertificateSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => certificatesService.getSettings(),
  });
}

export function useSaveCertificateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (form: CertificateSettingsForm) => certificatesService.saveSettings(form),
    onSuccess: (data) => {
      qc.setQueryData(SETTINGS_KEY, data);
      toast.success("Certificate settings saved");
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Couldn't save the settings")),
  });
}
