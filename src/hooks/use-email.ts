import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage } from "@/lib/api";
import { hasExtra, openEmailBatch, showSkipped } from "@/lib/messages";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { emailService } from "@/services/email.service";
import type {
  AutoEmailSave,
  AutoEmailWords,
  BatchEmailStatus,
  BulkEmailBody,
  BulkEmailTargets,
  EmailBatchListParams,
  EmailDesign,
  EmailTemplatePayload,
  EmailText,
} from "@/types/email";

const targetCount = (t: BulkEmailTargets) =>
  (t.leads?.length ?? 0) + (t.students?.length ?? 0) + (t.enrollments?.length ?? 0);

export function useEmailTemplates(enabled = true) {
  return useQuery({ queryKey: ["email-templates"], queryFn: emailService.templates, enabled });
}

/** The {{variables}} an email can use. They never change while the app is open. */
export function useEmailVariables(enabled = true) {
  return useQuery({ queryKey: ["email-variables"], queryFn: emailService.variables, staleTime: Infinity, enabled });
}

export function useSaveEmailTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: EmailTemplatePayload & { id?: number }) =>
      id != null ? emailService.updateTemplate(id, body) : emailService.createTemplate(body),
    onSuccess: (_, v) => {
      toast.success(v.id != null ? "Template saved" : "Template added");
      void qc.invalidateQueries({ queryKey: ["email-templates"] });
    },
  });
}

export function useDeleteEmailTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => emailService.deleteTemplate(id),
    onSuccess: () => {
      toast.success("Template deleted");
      void qc.invalidateQueries({ queryKey: ["email-templates"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the template")),
  });
}

/** The email as it would go out, a moment after the typing stops. */
function useDebouncedText(subject: string, body: string, delay: number) {
  // One string, so an unchanged text never starts the timer again.
  const [s, b] = JSON.parse(useDebouncedValue(JSON.stringify([subject, body]), delay)) as [string, string];
  return { subject: s, body: b };
}

export function useEmailPreview(subject: string, body: string, lead: number | null, enabled = true) {
  const text = useDebouncedText(subject, body, 350);
  return useQuery({
    queryKey: ["email-preview", text.subject, text.body, lead],
    queryFn: () => emailService.preview({ subject: text.subject, body: text.body, lead }),
    placeholderData: keepPreviousData,
    enabled,
    staleTime: 30_000,
  });
}

/**
 * Who a bulk email would reach and what is blank, as it is written: the people
 * picked and the addresses typed in besides them (`extra`, as typed).
 */
export function useBulkEmailCheck(
  targets: BulkEmailTargets,
  subject: string,
  body: string,
  extra = "",
  enabled = true,
) {
  const text = useDebouncedText(subject, body, 500);
  const typed = useDebouncedValue(extra, 500);
  return useQuery({
    queryKey: ["email-bulk-check", targets, text.subject, text.body, typed],
    queryFn: () =>
      emailService.checkBulk({
        ...targets,
        subject: text.subject,
        body: text.body,
        ...(hasExtra(typed) ? { extra_emails: typed } : {}),
      }),
    placeholderData: keepPreviousData,
    enabled: enabled && (targetCount(targets) > 0 || hasExtra(typed)),
    retry: false,
  });
}

export function useSendLeadEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leadId, ...body }: EmailText & { leadId: number; to?: string }) =>
      emailService.send(leadId, body),
    onSuccess: (data, v) => {
      toast.success("Email sent", { description: `To ${data.to}` });
      void qc.invalidateQueries({ queryKey: ["lead", "timeline", v.leadId] });
      void qc.invalidateQueries({ queryKey: ["email-templates"] });
      if (v.to) {
        void qc.invalidateQueries({ queryKey: ["lead"] });
        void qc.invalidateQueries({ queryKey: ["leads"] });
      }
    },
  });
}

export function useSendBulkEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BulkEmailBody) => emailService.sendBulk(body),
    onSuccess: (data) => {
      const noLead = data.skipped.filter((s) => s.student).length;
      const noEmail = data.skipped.length - noLead;
      const left = [
        noEmail ? `${noEmail} without an email address` : "",
        noLead ? `${noLead} with no lead` : "",
      ].filter(Boolean);
      const batch = data.batch;
      toast.success(`Email sent to ${data.sent} ${data.sent === 1 ? "person" : "people"}`, {
        description: left.length ? `${left.join(" and ")} left out` : undefined,
        duration: 10_000,
        // The send is kept: its page says who got it, who didn't and why.
        action: batch
          ? { label: "See who", onClick: () => openEmailBatch(batch.id) }
          : data.skipped.length
            ? { label: "See who", onClick: () => showSkipped("Left out of the email", data.skipped) }
            : undefined,
      });
      void qc.invalidateQueries({ queryKey: ["lead", "timeline"] });
      void qc.invalidateQueries({ queryKey: ["email-templates"] });
      void qc.invalidateQueries({ queryKey: ["emails", "batches"] });
    },
  });
}

/** Past bulk emails, newest first. */
export function useEmailBatches(params: EmailBatchListParams, enabled = true) {
  return useQuery({
    queryKey: ["emails", "batches", "list", params],
    queryFn: () => emailService.batches(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** One bulk email, asked again every 3 seconds while emails still wait. */
export function useEmailBatch(id: number | null) {
  return useQuery({
    queryKey: ["emails", "batches", "one", id],
    queryFn: () => emailService.batch(id as number),
    enabled: id != null,
    refetchInterval: (q) => (q.state.data?.status === "sending" ? 3_000 : false),
  });
}

/** Who a bulk email went to, by status. */
export function useBatchEmails(id: number | null, status: BatchEmailStatus | undefined, enabled = true) {
  return useQuery({
    queryKey: ["emails", "batches", "emails", id, status],
    queryFn: () => emailService.batchEmails(id as number, { status, page_size: 100 }),
    placeholderData: keepPreviousData,
    enabled: enabled && id != null,
  });
}

export function useSentEmail(leadId: number, emailId: number | null) {
  return useQuery({
    queryKey: ["lead", "email", leadId, emailId],
    queryFn: () => emailService.sent(leadId, emailId as number),
    enabled: emailId != null,
  });
}

/** Email templates › Automatic. */
export function useAutoEmails(enabled = true) {
  return useQuery({ queryKey: ["emails", "automatic"], queryFn: emailService.automatic, enabled });
}

export function useSaveAutoEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, ...body }: AutoEmailSave & { kind: string }) => emailService.saveAutomatic(kind, body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["emails", "automatic"] }),
  });
}

export function useResetAutoEmail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (kind: string) => emailService.resetAutomatic(kind),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["emails", "automatic"] }),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not reset the email")),
  });
}

export function useTestAutoEmail() {
  return useMutation({
    mutationFn: ({ kind, ...body }: { kind: string; words?: Partial<AutoEmailWords>; design?: Partial<EmailDesign> }) =>
      emailService.testAutomatic(kind, body),
    onSuccess: (data) => {
      if (data.ok) toast.success("Test email sent", { description: `To ${data.to}` });
      else toast.error("Test email not sent", { description: data.error });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not send the test email")),
  });
}

/** An automatic email with example values, a moment after the typing stops. */
export function useAutoEmailPreview(
  kind: string | null,
  words: Partial<AutoEmailWords> | undefined,
  design: Partial<EmailDesign> | undefined,
) {
  const body = useDebouncedValue(JSON.stringify({ kind, words, design }), 400);
  return useQuery({
    queryKey: ["emails", "preview", body],
    queryFn: () => emailService.previewAutomatic(JSON.parse(body) as Parameters<typeof emailService.previewAutomatic>[0]),
    placeholderData: keepPreviousData,
    enabled: kind != null,
    staleTime: 30_000,
  });
}

export function useEmailDesign(enabled = true) {
  return useQuery({ queryKey: ["emails", "design"], queryFn: emailService.design, enabled });
}

export function useSaveEmailDesign() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: EmailDesign) => emailService.saveDesign(body),
    onSuccess: (data) => {
      qc.setQueryData(["emails", "design"], data);
      void qc.invalidateQueries({ queryKey: ["emails", "preview"] });
    },
  });
}

export function useSendSyllabus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (leadId: number) => emailService.sendSyllabus(leadId),
    onSuccess: (data, leadId) => {
      toast.success("Syllabus sent", { description: `To ${data.to}` });
      void qc.invalidateQueries({ queryKey: ["lead", "timeline", leadId] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not send the syllabus")),
  });
}
