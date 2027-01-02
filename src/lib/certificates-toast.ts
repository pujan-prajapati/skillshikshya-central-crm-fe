import { toast } from "sonner";
import type { CertificatesGiven } from "@/types/course-batches";

/**
 * After a batch or shift is marked complete: "Batch completed. 3 certificates sent."
 * (or "saved" for Save only), with a link to the batch's Certificates tab.
 */
export function completedToast(what: "Batch" | "Shift", given: CertificatesGiven | undefined, openCertificates?: () => void) {
  const n = given?.issued ?? 0;
  const certs = n ? ` ${n} ${n === 1 ? "certificate" : "certificates"} ${given?.sent ? "sent" : "saved"}.` : "";
  toast.success(`${what} completed.${certs}`, {
    action: n && openCertificates ? { label: "Certificates", onClick: openCertificates } : undefined,
  });
}
