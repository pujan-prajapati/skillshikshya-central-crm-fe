import { MessageCircleMore, MessageSquareText } from "lucide-react";
import { useMemo, useState } from "react";
import { MessageComposer } from "@/components/messages/message-composer";
import type { RowAction } from "@/components/row-actions";
import { useMessageChannels } from "@/hooks/use-messages";
import { CHANNEL_LABEL, type MessageChannel } from "@/types/messages";

export const CHANNEL_ICON: Record<MessageChannel, React.ReactNode> = {
  sms: <MessageSquareText />,
  whatsapp: <MessageCircleMore />,
};

export const noRightText = (c: MessageChannel) => `You don't have the right to send ${CHANNEL_LABEL[c]}`;

/** The channels to offer: set up on the server; `allowed` false shows it disabled. */
export function useOfferedChannels() {
  const { data } = useMessageChannels();
  return useMemo(
    () =>
      data
        ? (["sms", "whatsapp"] as const)
            .filter((c) => data[c].ready)
            .map((c) => ({ channel: c, allowed: data[c].can_send }))
        : [],
    [data],
  );
}

/**
 * "Send SMS" / "Send WhatsApp" for one lead, as RowAction entries for a "…"
 * menu (or row buttons), plus the window to render once next to them.
 */
export function useLeadMessageActions(
  lead: { id: number; name: string } | null | undefined,
  inline: RowAction["inline"] = "menu",
): { actions: RowAction[]; dialog: React.ReactNode } {
  const offered = useOfferedChannels();
  const [channel, setChannel] = useState<MessageChannel | null>(null);
  const actions: RowAction[] = lead
    ? offered.map(({ channel: c, allowed }) => ({
        key: `send-${c}`,
        label: `Send ${CHANNEL_LABEL[c]}`,
        icon: CHANNEL_ICON[c],
        disabled: !allowed,
        inline,
        onSelect: () => setChannel(c),
      }))
    : [];
  const dialog = lead ? (
    <MessageComposer open={channel != null} channel={channel} lead={lead} onClose={() => setChannel(null)} />
  ) : null;
  return { actions, dialog };
}
