import { AlertTriangle, BookmarkPlus, ChevronDown, Clock, MessageSquareText, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ExtraRecipientsField } from "@/components/messages/extra-recipients-field";
import { MessageTextField } from "@/components/messages/message-text-field";
import { Segmented } from "@/components/segmented";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useRole } from "@/context/role";
import { useEmailVariables } from "@/hooks/use-email";
import {
  useBulkMessageCheck,
  useMessageChannels,
  useSaveMessageTemplate,
  useSendBulkMessage,
  useSendMessage,
  useSendableChannels,
} from "@/hooks/use-messages";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import {
  formatDuration,
  hasExtra,
  hasTextProblem,
  messageTextProblems,
  smsParts,
  targetCount,
} from "@/lib/messages";
import { extraBlocks } from "@/lib/sends";
import { cn } from "@/lib/utils";
import {
  CHANNEL_LABEL,
  type BulkMessageTargets,
  type MessageChannel,
  type MessageTemplate,
} from "@/types/messages";

/** "Save as text": keep what's typed as a saved text, for this channel or both. */
function SaveAsText({ channel, text }: { channel: MessageChannel; text: string }) {
  const save = useSaveMessageTemplate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [both, setBoth] = useState(false);
  const [error, setError] = useState("");

  function submit() {
    if (!name.trim()) return;
    save.mutate(
      { name: name.trim(), channel: both ? "" : channel, text },
      {
        onSuccess: () => {
          setOpen(false);
          setName("");
          setError("");
        },
        onError: (e) => {
          const fields = fieldErrorsOf(e);
          setError(fields.name || fields.text || apiErrorMessage(e, "Could not save the text"));
        },
      },
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setError("");
      }}
    >
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="ghost" className="h-7" disabled={!text.trim()}>
          <BookmarkPlus /> Save as text
        </Button>
      </PopoverTrigger>
      <PopoverContent portal={false} align="end" className="w-72 space-y-3 p-3">
        <div className="space-y-1.5">
          <Label htmlFor="save-text-name">Name</Label>
          <Input
            id="save-text-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                submit();
              }
            }}
            placeholder="e.g. Fee reminder"
            aria-invalid={error ? true : undefined}
            autoFocus
          />
          {error && <p className="text-destructive text-xs">{error}</p>}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={both} onCheckedChange={(v) => setBoth(v === true)} />
          For both SMS and WhatsApp
        </label>
        <div className="flex justify-end">
          <Button type="button" size="sm" onClick={submit} disabled={!name.trim()} loading={save.isPending}>
            Save
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** A list of names behind a "3 without a number" link. */
function PeopleLink({ text, people }: { text: string; people: { id: number; name: string }[] }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="text-amber-700 underline-offset-2 hover:underline dark:text-amber-500">
          {text}
        </button>
      </PopoverTrigger>
      <PopoverContent portal={false} className="max-h-64 w-64 overflow-y-auto p-3 text-sm">
        <ul className="space-y-1">
          {people.map((p) => (
            <li key={p.id} className="truncate">
              {p.name}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function Composer({
  channel: initialChannel,
  lead,
  bulk,
  noun = "lead",
  onClose,
  onSent,
}: MessageComposerProps & { channel: MessageChannel }) {
  const { can } = useRole();
  const channelsQ = useMessageChannels();
  const sendable = useSendableChannels();
  const info = channelsQ.data;
  const gapInfo = info?.gap ?? { default_min: 20, default_max: 60, floor: 10, limit: 600 };

  const [channel, setChannel] = useState<MessageChannel>(initialChannel);
  const [text, setText] = useState("");
  /** The saved text it started from; sent as `template` so its use is counted. */
  const [picked, setPicked] = useState<MessageTemplate | null>(null);
  const [to, setTo] = useState("");
  const [askNumber, setAskNumber] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [advanced, setAdvanced] = useState(false);
  const [gapMin, setGapMin] = useState(String(gapInfo.default_min));
  const [gapMax, setGapMax] = useState(String(gapInfo.default_max));
  const [confirm, setConfirm] = useState(false);
  /** "Also send to": numbers typed in besides the people picked (bulk only). */
  const [extra, setExtra] = useState("");
  const [extraError, setExtraError] = useState("");

  const isBulk = bulk != null;
  const count = bulk ? targetCount(bulk) : 1;
  const maxLength = info?.[channel].max_length ?? (channel === "sms" ? 1000 : 4000);

  const variablesQ = useEmailVariables();
  const variables = useMemo(() => variablesQ.data ?? [], [variablesQ.data]);
  const known = useMemo(() => (variables.length ? new Set(variables.map((v) => v.key)) : null), [variables]);
  const problems = messageTextProblems(text, known, maxLength);
  // A saved text for the other channel no longer applies; one for both still does.
  const template = picked && (picked.channel === "" || picked.channel === channel) ? picked.id : undefined;

  // The pause, as numbers; null when a box doesn't hold a whole number in range.
  const gMin = Number(gapMin);
  const gMax = Number(gapMax);
  const gapError =
    !Number.isInteger(gMin) || !Number.isInteger(gMax)
      ? "Whole seconds, please."
      : gMin < gapInfo.floor || gMax < gapInfo.floor
        ? `At least ${gapInfo.floor} seconds, so the number isn't banned.`
        : gMin > gapInfo.limit || gMax > gapInfo.limit
          ? `At most ${gapInfo.limit} seconds.`
          : gMax < gMin
            ? "The second number can't be smaller than the first."
            : "";

  const bulkBody = useMemo(
    () => ({
      ...(bulk ?? {}),
      channel,
      text,
      ...(gapError ? {} : { gap_min: gMin, gap_max: gMax }),
      ...(hasExtra(extra) ? { extra_numbers: extra } : {}),
    }),
    [bulk, channel, text, gapError, gMin, gMax, extra],
  );
  const sendBody = template != null ? { ...bulkBody, template } : bulkBody;
  const check = useBulkMessageCheck(bulkBody, isBulk);
  const sendOne = useSendMessage();
  const sendMany = useSendBulkMessage();
  const sending = sendOne.isPending || sendMany.isPending;

  // A new channel: earlier server errors no longer apply.
  useEffect(() => {
    setErrors({});
    setExtraError("");
  }, [channel]);

  // For the confirm step: the server's figure (longest filled text) when there is one.
  const parts = channel === "sms" ? (isBulk ? (check.data?.sms_parts || smsParts(text)) : smsParts(text)) : null;
  const reach = isBulk ? (check.data?.sending ?? 0) : 1;
  // What the check says of the typed-in numbers, and its refusal (e.g. more than 50).
  const extraCheck = hasExtra(extra) ? check.data?.extra_numbers : undefined;
  const shownExtraError = hasExtra(extra) ? extraError || fieldErrorsOf(check.error).extra_numbers : undefined;
  const typedGoing = extraCheck?.sending.length ?? 0;
  const canSend =
    text.trim() !== "" &&
    !hasTextProblem(problems) &&
    !sending &&
    (isBulk
      ? !gapError && check.data != null && reach > 0 && !extraBlocks(extra, extraCheck, shownExtraError)
      : !askNumber || to.trim() !== "");

  function pickSaved(t: MessageTemplate) {
    setText(t.text);
    setPicked(t);
  }

  function fail(e: unknown) {
    const fields = fieldErrorsOf(e);
    setErrors(fields);
    if (fields.to) setAskNumber(true);
    if (fields.extra_numbers) setExtraError(fields.extra_numbers);
    if (Object.keys(fields).length === 0 || fields.channel || fields.leads) {
      toast.error(fields.leads || apiErrorMessage(e, `Could not send the ${CHANNEL_LABEL[channel]}`));
    }
  }

  function send() {
    if (!canSend) return;
    if (isBulk) {
      sendMany.mutate(sendBody, {
        onSuccess: () => {
          onSent?.();
          onClose();
        },
        onError: (e) => {
          setConfirm(false);
          fail(e);
        },
      });
    } else if (lead) {
      sendOne.mutate(
        {
          leadId: lead.id,
          channel,
          text,
          ...(askNumber && to.trim() ? { to: to.trim() } : {}),
          ...(template != null ? { template } : {}),
        },
        {
          onSuccess: () => {
            onSent?.();
            onClose();
          },
          onError: fail,
        },
      );
    }
  }

  const noPhone = check.data?.no_phone ?? [];
  const noLead = check.data?.no_lead ?? [];
  const missing = check.data?.missing ?? [];
  const label = CHANNEL_LABEL[channel];
  const title = isBulk
    ? count > 0
      ? `Message ${count} ${noun}${count === 1 ? "" : "s"}`
      : `Send ${label}`
    : `${label} to ${lead?.name ?? "this lead"}`;

  return (
    <>
      <Dialog open onOpenChange={(o) => !o && !sending && onClose()}>
        <DialogContent
          className="sm:max-w-xl"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              if (!canSend) return;
              if (isBulk) setConfirm(true);
              else send();
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="truncate">{title}</DialogTitle>
            <DialogDescription>
              {isBulk
                ? "Plain text. Each person gets their own copy, with the variables filled in."
                : "Plain text. It goes at once."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {sendable.length > 1 && (
              <Segmented
                label="Send as"
                value={channel}
                onChange={setChannel}
                options={sendable.map((c) => ({ value: c, label: CHANNEL_LABEL[c] }))}
              />
            )}
            {errors.channel && <p className="text-destructive text-sm">{errors.channel}</p>}

            {!isBulk && (
              <div className="space-y-1.5 text-sm">
                {askNumber ? (
                  <>
                    <Label htmlFor="message-to">To</Label>
                    <Input
                      id="message-to"
                      type="tel"
                      inputMode="tel"
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                      placeholder={channel === "sms" ? "98…" : "98… or +44…"}
                      aria-invalid={errors.to ? true : undefined}
                      className="h-9 max-w-xs"
                      autoFocus
                    />
                    {errors.to ? (
                      <p className="text-destructive text-xs">{errors.to}</p>
                    ) : (
                      <p className="text-muted-foreground text-xs">
                        {channel === "sms"
                          ? "A Nepal mobile number (98… or 97…)."
                          : "A Nepal number, or another country's with + and its code."}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-muted-foreground">
                    To the lead's number.{" "}
                    <button
                      type="button"
                      className="text-foreground underline-offset-2 hover:underline"
                      onClick={() => setAskNumber(true)}
                    >
                      Another number
                    </button>
                  </p>
                )}
              </div>
            )}

            <MessageTextField
              id="message-text"
              value={text}
              onChange={(v) => {
                setText(v);
                if (!v.trim()) setPicked(null);
              }}
              channel={channel}
              maxLength={maxLength}
              variables={variables}
              onPickSaved={pickSaved}
              error={errors.text}
              partsSuffix={isBulk ? " per person" : ""}
              parts={isBulk ? check.data?.sms_parts : undefined}
              autoFocus={isBulk || !askNumber}
              actions={can("messages.templates.add") ? <SaveAsText channel={channel} text={text} /> : undefined}
            >
              {picked && template == null && (
                <p className="text-muted-foreground text-xs">
                  "{picked.name}" is a {picked.channel_display} text; it won't be counted as used.
                </p>
              )}
              {missing.length > 0 && (
                <p className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-500">
                  <AlertTriangle className="mt-px size-3.5 shrink-0" />
                  Blank for some: {missing.map((m) => `${m.label} (${m.leads})`).join(", ")}
                </p>
              )}
            </MessageTextField>

            {isBulk && (
              <ExtraRecipientsField
                id="message-extra"
                kind={channel}
                value={extra}
                onChange={(v) => {
                  setExtra(v);
                  setExtraError("");
                }}
                check={extraCheck}
                error={shownExtraError}
              />
            )}

            {isBulk && (
              <div className="bg-muted/40 space-y-2 rounded-lg border p-3 text-sm">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium">
                    {check.data
                      ? `Goes to ${reach} ${reach === 1 ? "person" : "people"}${
                          typedGoing > 0 ? ` (${typedGoing} typed in)` : ""
                        }`
                      : count > 0 || hasExtra(extra)
                        ? "Checking who gets it…"
                        : "Type a number above to send."}
                  </span>
                  {noPhone.length > 0 && (
                    <PeopleLink
                      text={`${noPhone.length} without a number for ${label} left out`}
                      people={noPhone}
                    />
                  )}
                  {noLead.length > 0 && (
                    <PeopleLink
                      text={
                        noLead.length === 1
                          ? "1 student has no lead and won't get it"
                          : `${noLead.length} students have no lead and won't get it`
                      }
                      people={noLead}
                    />
                  )}
                </p>
                {check.data && reach > 1 && (
                  <p className="text-muted-foreground flex items-center gap-1.5">
                    <Clock className="size-3.5" />
                    {formatDuration(check.data.estimated_seconds)} for everyone. It sends on the server, so you can
                    close this page.
                  </p>
                )}
                <button
                  type="button"
                  className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs"
                  aria-expanded={advanced}
                  onClick={() => setAdvanced((a) => !a)}
                >
                  <ChevronDown className={cn("size-3.5 transition-transform", advanced && "rotate-180")} />
                  Advanced
                </button>
                {advanced && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span>Wait between messages:</span>
                      <Input
                        type="number"
                        aria-label="Shortest wait, seconds"
                        min={gapInfo.floor}
                        max={gapInfo.limit}
                        value={gapMin}
                        onChange={(e) => setGapMin(e.target.value)}
                        aria-invalid={gapError || errors.gap_min ? true : undefined}
                        className="h-8 w-20"
                      />
                      <span>to</span>
                      <Input
                        type="number"
                        aria-label="Longest wait, seconds"
                        min={gapInfo.floor}
                        max={gapInfo.limit}
                        value={gapMax}
                        onChange={(e) => setGapMax(e.target.value)}
                        aria-invalid={gapError || errors.gap_max ? true : undefined}
                        className="h-8 w-20"
                      />
                      <span>seconds</span>
                    </div>
                    {gapError || errors.gap_min || errors.gap_max ? (
                      <p className="text-destructive text-xs">{gapError || errors.gap_min || errors.gap_max}</p>
                    ) : (
                      <p className="text-muted-foreground text-xs">
                        A pause keeps the number from being flagged as spam. At least {gapInfo.floor} seconds, so
                        the number isn't banned.
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={onClose} disabled={sending}>
              Cancel
            </Button>
            <Button
              disabled={!canSend}
              loading={sending}
              onClick={() => (isBulk ? setConfirm(true) : send())}
            >
              {isBulk ? <Send /> : <MessageSquareText />}
              {isBulk ? `Send to ${reach}` : `Send ${label}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirm} onOpenChange={(o) => !sending && setConfirm(o)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Send this {label} to {reach} {reach === 1 ? "person" : "people"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {[
                check.data && reach > 1 ? `${formatDuration(check.data.estimated_seconds)}, one at a time.` : "",
                parts != null && parts > 1 ? `Each message is ${parts} SMS.` : "",
                noPhone.length + noLead.length > 0 ? `${noPhone.length + noLead.length} left out.` : "",
                "It can be stopped from its progress.",
              ]
                .filter(Boolean)
                .join(" ")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={sending}
              onClick={(e) => {
                e.preventDefault();
                send();
              }}
            >
              Send
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export interface MessageComposerProps {
  /** One lead: sends at once to its number (or a typed one). */
  lead?: { id: number; name: string };
  /** Many people: one message each, sent one by one with a pause. */
  bulk?: BulkMessageTargets;
  /** What the people are called: "lead" (default) or "student". */
  noun?: string;
  onClose: () => void;
  onSent?: () => void;
}

/**
 * The SMS / WhatsApp window: plain text with the email variables, a counter
 * and SMS parts; for many people also who gets it, the pause and the time it
 * takes. It starts empty each time it opens.
 */
export function MessageComposer({
  open,
  channel,
  ...props
}: MessageComposerProps & { open: boolean; channel: MessageChannel | null }) {
  if (!open || channel == null) return null;
  // A bulk send may go to typed-in numbers only, with no one picked.
  if (!props.lead && !props.bulk) return null;
  return <Composer channel={channel} {...props} />;
}
