import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { certificateTemplatesService } from "@/services/certificate-templates.service";
import type { CertificateTemplateForm, CertificateTemplateListParams } from "@/types/certificates";

const KEY = "certificate-templates";

/** The rights on the templates page; admins have every one. */
export function useCertificateTemplateRights() {
  const { hasPerm } = useAuth();
  const canView = hasPerm("course.view_certificatetemplate");
  const canAdd = hasPerm("course.add_certificatetemplate");
  const canChange = hasPerm("course.change_certificatetemplate");
  const canDelete = hasPerm("course.delete_certificatetemplate");
  return {
    canAdd,
    canChange,
    canDelete,
    /** The page shows in Settings for any of the four. */
    canOpen: canView || canAdd || canChange || canDelete,
    /** Preview needs the add or change right. */
    canPreview: canAdd || canChange,
  };
}

/** Listing is open to everyone signed in: the give dialogs need the picker. */
export function useCertificateTemplates(params: CertificateTemplateListParams = {}, enabled = true) {
  return useQuery({
    queryKey: [KEY, params],
    queryFn: () => certificateTemplatesService.list({ page_size: 200, ...params }),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useCertificateTemplateTokens(enabled = true) {
  return useQuery({
    queryKey: [KEY, "tokens"],
    queryFn: () => certificateTemplatesService.tokens(),
    enabled,
    staleTime: Infinity,
  });
}

/** The HTML filled with made-up values; null html skips the call. */
export function useCertificateTemplatePreview(html: string | null) {
  return useQuery({
    queryKey: [KEY, "preview", html],
    queryFn: () => certificateTemplatesService.preview(html as string),
    enabled: html != null && html.trim() !== "",
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    retry: false,
  });
}

export function useOpenTemplatePdf() {
  return useMutation({
    mutationFn: (html: string) => certificateTemplatesService.openPreviewPdf(html),
    onError: (e) => toast.error(apiErrorMessage(e, "Could not make the PDF")),
  });
}

/** Saving one can clear another's Default on the server, so the whole list refetches. */
function useRefetchTemplates() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: [KEY] });
}

/** Errors are left to the form, which shows them under each field. */
export function useSaveCertificateTemplate() {
  const refetch = useRefetchTemplates();
  return useMutation({
    mutationFn: ({ id, form }: { id?: number; form: CertificateTemplateForm }) =>
      id ? certificateTemplatesService.update(id, form) : certificateTemplatesService.create(form),
    onSuccess: (_, { id }) => {
      toast.success(id ? "Template saved" : "Template added");
      refetch();
    },
  });
}

export function useSetCertificateTemplateActive() {
  const refetch = useRefetchTemplates();
  return useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      certificateTemplatesService.update(id, { is_active: active }),
    onSuccess: (_, { active }) => {
      toast.success(active ? "Template turned on" : "Template turned off");
      refetch();
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not change the template")),
  });
}

/** Errors are left to the caller, which offers Turn off when certificates use it. */
export function useDeleteCertificateTemplate() {
  const refetch = useRefetchTemplates();
  return useMutation({
    mutationFn: (id: number) => certificateTemplatesService.remove(id),
    onSuccess: () => {
      toast.success("Template deleted");
      refetch();
    },
  });
}
