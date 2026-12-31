import type { CertificateIssueExtras } from "@/types/certificates";

/** The template and Chat notices as the API takes them; each left out when not set. */
export function issueExtrasBody({ template, chatTriggers }: CertificateIssueExtras = {}) {
  return {
    ...(template != null ? { template } : {}),
    ...(chatTriggers ? { chat_triggers: chatTriggers } : {}),
  };
}
