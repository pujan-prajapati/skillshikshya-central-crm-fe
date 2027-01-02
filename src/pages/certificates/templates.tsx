import { Navigate } from "react-router-dom";
import { NoAccess } from "@/components/no-access";
import { useAuth } from "@/context/auth";
import { useCertificateTemplateRights } from "@/hooks/use-certificate-templates";
import { CertificateTemplatesSettingsPanel } from "../settings/certificate-templates-settings";

/** Certificate templates for users with a template right; admins have it in Settings. */
export default function CertificateTemplatesPage() {
  const { user } = useAuth();
  const { canOpen } = useCertificateTemplateRights();
  if (user?.is_staff) return <Navigate to="/settings?section=certificate-templates" replace />;
  if (!canOpen) return <NoAccess />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Certificate templates</h1>
      <CertificateTemplatesSettingsPanel />
    </div>
  );
}
