import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { CHANNEL_ICON, noRightText, useOfferedChannels } from "@/hooks/use-lead-message-actions";
import { CHANNEL_LABEL, type BulkMessageTargets, type MessageChannel } from "@/types/messages";
import { MessageComposer } from "./message-composer";

/**
 * "SMS" and "WhatsApp" for a bulk bar, next to Email: one message each to
 * exactly the ticked rows (`target`: students, enrollments or leads), sent one
 * by one on the server. Hidden for a channel that isn't set up.
 */
export function BulkMessageButtons({
  target,
  ids,
  noun = "student",
  onSent,
}: {
  target: keyof BulkMessageTargets;
  ids: number[];
  noun?: string;
  onSent?: () => void;
}) {
  const offered = useOfferedChannels();
  const [channel, setChannel] = useState<MessageChannel | null>(null);
  const bulk = useMemo<BulkMessageTargets>(() => ({ [target]: ids }), [target, ids]);
  if (offered.length === 0) return null;
  return (
    <>
      {offered.map(({ channel: c, allowed }) => (
        <span key={c} className="inline-flex" title={allowed ? undefined : noRightText(c)}>
          <Button
            size="sm"
            variant="outline"
            disabled={!allowed || ids.length === 0}
            onClick={() => setChannel(c)}
          >
            {CHANNEL_ICON[c]} {CHANNEL_LABEL[c]}
          </Button>
        </span>
      ))}
      <MessageComposer
        open={channel != null}
        channel={channel}
        bulk={bulk}
        noun={noun}
        onClose={() => setChannel(null)}
        onSent={onSent}
      />
    </>
  );
}

/** "SMS" and "WhatsApp" buttons for one lead (lead sheet, side panel), next to its Email. */
export function LeadMessageButtons({
  lead,
  size = "sm",
  iconOnly,
  className,
}: {
  lead: { id: number; name: string };
  size?: "sm" | "default" | "icon";
  /** Icon buttons with the label as their title. */
  iconOnly?: boolean;
  className?: string;
}) {
  const offered = useOfferedChannels();
  const [channel, setChannel] = useState<MessageChannel | null>(null);
  if (offered.length === 0) return null;
  return (
    <>
      {offered.map(({ channel: c, allowed }) => (
        <span key={c} className="inline-flex" title={allowed ? undefined : noRightText(c)}>
          <Button
            type="button"
            size={iconOnly ? "icon" : size}
            variant="outline"
            className={className}
            disabled={!allowed}
            title={allowed ? `Send ${CHANNEL_LABEL[c]}` : undefined}
            aria-label={`Send ${CHANNEL_LABEL[c]}`}
            onClick={() => setChannel(c)}
          >
            {CHANNEL_ICON[c]}
            {!iconOnly && CHANNEL_LABEL[c]}
          </Button>
        </span>
      ))}
      <MessageComposer open={channel != null} channel={channel} lead={lead} onClose={() => setChannel(null)} />
    </>
  );
}
