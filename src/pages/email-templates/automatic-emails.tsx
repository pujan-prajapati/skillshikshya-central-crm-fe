/** Email templates › Automatic: the emails the CRM sends by itself. Pick one on the left, change it on the right. */
import { AlertTriangle, RotateCcw, Send, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { EmailFields } from "@/components/email/email-fields";
import { EmailPreviewFrame } from "@/components/email/email-preview-frame";
import { MessageTextField } from "@/components/messages/message-text-field";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ErrorState } from "@/components/states/error-state";
import {
  useAutoEmailPreview,
  useAutoEmails,
  useEmailDesign,
  useResetAutoEmail,
  useSaveAutoEmail,
  useTestAutoEmail,
} from "@/hooks/use-email";
import { useMessageChannels } from "@/hooks/use-messages";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { fillSamples, hasTextProblem, messageTextProblems } from "@/lib/messages";
import { formatDateTime } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type {
  AutoEmail,
  EmailVariable,
  ReminderChannels,
  ReminderDays,
  ReminderMessageStep,
  ReminderSettings,
} from "@/types/email";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

interface Form {
  subject: string;
  message: string;
  closing: string;
  signoff: string;
  cc: string[];
  /** Payment reminder's days, as typed. */
  days: Record<keyof ReminderDays, string> | null;
  /** Payment reminder's email / SMS / WhatsApp. */
  channels: ReminderChannels | null;
}

const MESSAGE_STEPS: { key: ReminderMessageStep; label: string }[] = [
  { key: "before_due", label: "Before the due date" },
  { key: "due_today", label: "On the due date" },
  { key: "late", label: "When late" },
];
const DEFAULT_MAX = { sms: 1000, whatsapp: 4000 } as const;

const DAY_FIELDS: { key: keyof ReminderDays; label: string }[] = [
  { key: "days_before", label: "Days before due" },
  { key: "late_days", label: "Overdue after (days)" },
  { key: "call_days", label: "Call after (days)" },
];

function formOf(e: AutoEmail): Form {
  const days = e.reminder
    ? {
        days_before: String(e.reminder.days_before),
        late_days: String(e.reminder.late_days),
        call_days: String(e.reminder.call_days),
      }
    : null;
  const r = e.reminder;
  const channels: ReminderChannels | null = r
    ? {
        email_on: r.email_on ?? true,
        sms_on: r.sms_on ?? false,
        whatsapp_on: r.whatsapp_on ?? false,
        message_steps: r.message_steps ?? ["before_due", "due_today", "late"],
        sms_text: r.sms_text ?? "",
        whatsapp_text: r.whatsapp_text ?? "",
      }
    : null;
  return { subject: e.subject, message: e.message, closing: e.closing, signoff: e.signoff, cc: e.cc, days, channels };
}

function same(a: Form, b: Form) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function AutomaticEmails() {
  const emailsQ = useAutoEmails();
  const emails = emailsQ.data ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [askLeave, setAskLeave] = useState<null | (() => void)>(null);

  const kind = selected ?? emails[0]?.kind ?? null;
  const current = emails.find((e) => e.kind === kind);

  function pick(next: string) {
    if (next === kind) return;
    const go = () => {
      setDirty(false);
      setSelected(next);
    };
    if (dirty) setAskLeave(() => go);
    else go();
  }

  if (emailsQ.isError) {
    return (
      <ErrorState
        description={apiErrorMessage(emailsQ.error, "Couldn't load the automatic emails.")}
        onRetry={() => void emailsQ.refetch()}
      />
    );
  }

  return (
    <>
      <div className="bg-card grid overflow-hidden rounded-lg border lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="border-b lg:border-r lg:border-b-0">
          {emailsQ.isLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : (
            <ul className="max-h-[75dvh] overflow-y-auto p-2">
              {emails.map((e) => (
                <li key={e.kind}>
                  <button
                    type="button"
                    onClick={() => pick(e.kind)}
                    aria-current={e.kind === kind}
                    className={cn(
                      "w-full rounded-md px-3 py-2.5 text-left transition-colors",
                      e.kind === kind ? "bg-brand-fixed-dim/20" : "hover:bg-muted",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{e.label}</span>
                      {!e.enabled && (
                        <Badge variant="secondary" className="shrink-0">
                          Off
                        </Badge>
                      )}
                    </span>
                    <span className="text-muted-foreground block truncate text-xs">To {e.to.toLowerCase()}</span>
                    <span className="text-muted-foreground block truncate text-[11px]">{e.when}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {current ? (
          <AutoEmailForm key={current.kind} email={current} onDirty={setDirty} />
        ) : (
          <div className="p-6">
            <Skeleton className="h-96 w-full" />
          </div>
        )}
      </div>

      <AlertDialog open={askLeave != null} onOpenChange={(o) => !o && setAskLeave(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
            <AlertDialogDescription className="sr-only">The changes are not saved.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() => {
                const then = askLeave;
                setAskLeave(null);
                then?.();
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function AutoEmailForm({ email, onDirty }: { email: AutoEmail; onDirty: (dirty: boolean) => void }) {
  const designQ = useEmailDesign();
  const save = useSaveAutoEmail();
  const toggle = useSaveAutoEmail();
  const reset = useResetAutoEmail();
  const test = useTestAutoEmail();

  const [form, setForm] = useState<Form>(() => formOf(email));
  const [baseline, setBaseline] = useState<Form>(() => formOf(email));
  const [resetKey, setResetKey] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [askReset, setAskReset] = useState(false);

  const dirty = !same(form, baseline);
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const variables: EmailVariable[] = email.variables.map((v) => ({ ...v, group: "Variables" }));
  const known = new Set(email.variables.map((v) => v.key));
  const unknown = [
    ...new Set(
      [form.subject, form.message, form.closing]
        .flatMap((text) => [...text.matchAll(new RegExp(TOKEN.source, "g"))].map((m) => m[1]))
        .filter((key) => !known.has(key)),
    ),
  ];
  const words = email.words
    ? { subject: form.subject, message: form.message, closing: form.closing, signoff: form.signoff }
    : undefined;
  const preview = useAutoEmailPreview(email.kind, words, undefined);
  const channelsQ = useMessageChannels();
  const maxLength = {
    sms: channelsQ.data?.sms.max_length ?? DEFAULT_MAX.sms,
    whatsapp: channelsQ.data?.whatsapp.max_length ?? DEFAULT_MAX.whatsapp,
  };
  const channelProblem = form.channels && email.reminder ? reminderChannelsProblem(form.channels, email.reminder, maxLength) : "";

  function load(next: AutoEmail) {
    const f = formOf(next);
    setForm(f);
    setBaseline(f);
    setErrors({});
    setResetKey((k) => k + 1);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate(
      {
        kind: email.kind,
        ...(words ?? {}),
        ...(email.has_cc ? { cc: form.cc } : {}),
        ...(form.days
          ? {
              days_before: Number(form.days.days_before),
              late_days: Number(form.days.late_days),
              call_days: Number(form.days.call_days),
            }
          : {}),
        ...(form.channels ?? {}),
      },
      {
        onSuccess: (data) => {
          toast.success(`${email.label} saved`);
          load(data);
        },
        onError: (err) => {
          const fields = fieldErrorsOf(err);
          setErrors(fields);
          if (Object.keys(fields).length === 0) toast.error(apiErrorMessage(err, "Could not save the email"));
        },
      },
    );
  }

  const editable = email.words || email.has_cc;

  return (
    <form onSubmit={submit} className="grid min-w-0 xl:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
      <div className="flex min-w-0 flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{email.label}</h2>
            <p className="text-muted-foreground text-sm">
              To {email.to.toLowerCase()} · {email.when}
            </p>
          </div>
          {email.can_turn_off ? (
            <label className="flex items-center gap-2 text-sm font-medium">
              <Switch
                checked={email.enabled}
                disabled={toggle.isPending}
                onCheckedChange={(on) =>
                  toggle.mutate(
                    { kind: email.kind, enabled: on },
                    {
                      onSuccess: () => toast.success(`${email.label} turned ${on ? "on" : "off"}`),
                      onError: (err) => toast.error(apiErrorMessage(err, "Could not change the email")),
                    },
                  )
                }
              />
              {email.enabled ? "On" : "Off"}
            </label>
          ) : (
            <Badge variant="brand">Always on</Badge>
          )}
        </div>

        {form.days && (
          <div className="grid gap-3 sm:grid-cols-3">
            {DAY_FIELDS.map(({ key, label }) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`reminder-${key}`}>{label}</Label>
                <Input
                  id={`reminder-${key}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={form.days?.[key] ?? ""}
                  aria-invalid={!!errors[key]}
                  onChange={(e) =>
                    setForm((f) => (f.days ? { ...f, days: { ...f.days, [key]: e.target.value } } : f))
                  }
                />
                {errors[key] && <p className="text-destructive text-xs">{errors[key]}</p>}
              </div>
            ))}
          </div>
        )}

        {form.channels && email.reminder && (
          <ReminderChannelsFields
            reminder={email.reminder}
            value={form.channels}
            maxLength={maxLength}
            errors={errors}
            onChange={(channels) => setForm((f) => ({ ...f, channels }))}
          />
        )}

        {email.words && (
          <>
            <div className="space-y-1.5">
              <Label>{form.channels ? "Email message" : "Message"}</Label>
              <EmailFields
                value={{ subject: form.subject, body: form.message }}
                resetKey={resetKey}
                variables={variables}
                bodyClassName="min-h-44"
                onChange={(v, isReset) => {
                  setForm((f) => ({ ...f, subject: v.subject, message: v.body }));
                  if (isReset) setBaseline((b) => ({ ...b, subject: v.subject, message: v.body }));
                }}
              />
              {errors.subject && <p className="text-destructive text-xs">{errors.subject}</p>}
              {errors.message && <p className="text-destructive text-xs">{errors.message}</p>}
            </div>
            <div className="space-y-1.5">
              <Label>Closing</Label>
              <EmailFields
                value={{ subject: "", body: form.closing }}
                resetKey={resetKey}
                variables={variables}
                hideSubject
                placeholder="Closing"
                bodyClassName="min-h-28"
                onChange={(v, isReset) => {
                  setForm((f) => ({ ...f, closing: v.body }));
                  if (isReset) setBaseline((b) => ({ ...b, closing: v.body }));
                }}
              />
              {errors.closing && <p className="text-destructive text-xs">{errors.closing}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auto-signoff">Sign-off</Label>
              <Input
                id="auto-signoff"
                value={form.signoff}
                maxLength={120}
                placeholder={designQ.data?.signoff}
                onChange={(e) => setForm((f) => ({ ...f, signoff: e.target.value }))}
                aria-invalid={!!errors.signoff}
              />
              {errors.signoff && <p className="text-destructive text-xs">{errors.signoff}</p>}
            </div>
          </>
        )}

        {email.has_cc && (
          <div className="space-y-1.5">
            <Label htmlFor="auto-cc">CC</Label>
            <EmailListInput id="auto-cc" value={form.cc} onChange={(cc) => setForm((f) => ({ ...f, cc }))} />
            {errors.cc && <p className="text-destructive text-xs">{errors.cc}</p>}
          </div>
        )}

        {unknown.length > 0 && (
          <p className="text-destructive flex items-start gap-1.5 text-xs">
            <AlertTriangle className="mt-px size-3.5 shrink-0" />
            Not a variable of this email: {unknown.map((k) => `{{${k}}}`).join(", ")}
          </p>
        )}

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {email.changed && (
              <Button type="button" variant="ghost" onClick={() => setAskReset(true)}>
                <RotateCcw /> Built-in words
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              loading={test.isPending}
              disabled={unknown.length > 0}
              onClick={() => test.mutate({ kind: email.kind, words })}
            >
              <Send /> Send test
            </Button>
          </div>
          {editable && (
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={!dirty || save.isPending} onClick={() => load(email)}>
                Undo changes
              </Button>
              <Button
                type="submit"
                variant="brand"
                loading={save.isPending}
                disabled={!dirty || unknown.length > 0 || (email.words && !form.subject.trim()) || !!channelProblem}
              >
                Save
              </Button>
            </div>
          )}
        </div>
        {email.updated_at && (
          <p className="text-muted-foreground text-xs">
            Last saved{email.updated_by_name ? ` by ${email.updated_by_name}` : ""} · {formatDateTime(email.updated_at)}
          </p>
        )}
      </div>

      <div className="bg-muted/40 flex min-h-0 flex-col gap-3 border-t p-4 xl:border-t-0 xl:border-l">
        <span className="text-sm font-medium">Preview</span>
        <div className="bg-background rounded-md border px-3 py-2 text-sm">
          <span className="text-muted-foreground">Subject: </span>
          <span className="font-medium">{preview.data?.subject || "—"}</span>
        </div>
        <EmailPreviewFrame
          html={preview.data?.html}
          loading={preview.isFetching}
          className="h-[620px] xl:h-auto xl:min-h-[620px] xl:flex-1"
        />
      </div>

      <AlertDialog open={askReset} onOpenChange={setAskReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Use the built-in words?</AlertDialogTitle>
            <AlertDialogDescription>
              The subject, message, closing and sign-off go back to the built-in ones.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reset.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={reset.isPending}
              onClick={(e) => {
                e.preventDefault();
                reset.mutate(email.kind, {
                  onSuccess: (data) => {
                    setAskReset(false);
                    toast.success(`${email.label} uses the built-in words`);
                    load(data);
                  },
                });
              }}
            >
              Use built-in words
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}

/** Why the reminder's Send by block can't be saved yet, or "". */
function reminderChannelsProblem(
  c: ReminderChannels,
  r: ReminderSettings,
  maxLength: { sms: number; whatsapp: number },
): string {
  if (!c.email_on && !c.sms_on && !c.whatsapp_on) return "Keep at least one of email, SMS or WhatsApp on.";
  if ((c.sms_on || c.whatsapp_on) && c.message_steps.length === 0) return "Pick at least one step.";
  const known = new Set(r.message_variables.map((v) => v.key));
  for (const ch of ["sms", "whatsapp"] as const) {
    if (!c[`${ch}_on`]) continue;
    const text = c[`${ch}_text`];
    if (!text.trim()) return "Write the message.";
    if (hasTextProblem(messageTextProblems(text, known, maxLength[ch]))) return "Fix the message.";
  }
  return "";
}

/**
 * Payment reminder › Send by: email, SMS and WhatsApp, the steps the messages
 * go on, and each message's text with a sample preview.
 */
function ReminderChannelsFields({
  reminder,
  value,
  maxLength,
  errors,
  onChange,
}: {
  reminder: ReminderSettings;
  value: ReminderChannels;
  maxLength: { sms: number; whatsapp: number };
  errors: Record<string, string>;
  onChange: (next: ReminderChannels) => void;
}) {
  const set = (patch: Partial<ReminderChannels>) => onChange({ ...value, ...patch });
  const variables: EmailVariable[] = useMemo(
    () => reminder.message_variables.map((v) => ({ ...v, group: "Variables" })),
    [reminder.message_variables],
  );
  const noneOn = !value.email_on && !value.sms_on && !value.whatsapp_on;
  const messagesOn = value.sms_on || value.whatsapp_on;

  const boxes: { key: "email_on" | "sms_on" | "whatsapp_on"; label: string; off?: string }[] = [
    { key: "email_on", label: "Email" },
    { key: "sms_on", label: "SMS", off: reminder.sms_ready ? undefined : "SMS isn't set up yet. Set it up on Settings › SMS and WhatsApp." },
    {
      key: "whatsapp_on",
      label: "WhatsApp",
      off: reminder.whatsapp_ready ? undefined : "WhatsApp isn't set up yet. Set it up on Settings › SMS and WhatsApp.",
    },
  ];

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="space-y-2">
        <Label>Send by</Label>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {boxes.map((b) => {
            // Not set up: it can still be turned off, never on.
            const disabled = !!b.off && !value[b.key];
            return (
              <label
                key={b.key}
                title={b.off}
                className={cn("flex items-center gap-2 text-sm", disabled && "text-muted-foreground")}
              >
                <Checkbox
                  checked={value[b.key]}
                  disabled={disabled}
                  onCheckedChange={(on) => set({ [b.key]: on === true })}
                />
                {b.label}
                {b.off && <span className="text-muted-foreground text-xs">({b.off})</span>}
              </label>
            );
          })}
        </div>
        {noneOn ? (
          <p className="text-destructive text-xs">Keep at least one of email, SMS or WhatsApp on.</p>
        ) : (
          errors.email_on && <p className="text-destructive text-xs">{errors.email_on}</p>
        )}
        {!value.email_on && !noneOn && (
          <p className="text-muted-foreground text-xs">
            No email goes out. The email's words below are kept for when it's turned back on.
          </p>
        )}
      </div>

      {messagesOn && (
        <div className="space-y-2">
          <Label>SMS / WhatsApp for</Label>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {MESSAGE_STEPS.map((st) => (
              <label key={st.key} className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={value.message_steps.includes(st.key)}
                  onCheckedChange={(on) =>
                    set({
                      message_steps: MESSAGE_STEPS.map((x) => x.key).filter((k) =>
                        k === st.key ? on === true : value.message_steps.includes(k),
                      ),
                    })
                  }
                />
                {st.label}
              </label>
            ))}
          </div>
          {value.message_steps.length === 0 ? (
            <p className="text-destructive text-xs">Pick at least one step.</p>
          ) : errors.message_steps ? (
            <p className="text-destructive text-xs">{errors.message_steps}</p>
          ) : (
            <p className="text-muted-foreground text-xs">The call step is never a message.</p>
          )}
        </div>
      )}

      {(["sms", "whatsapp"] as const).map((ch) => {
        if (!value[`${ch}_on`]) return null;
        const label = ch === "sms" ? "SMS" : "WhatsApp";
        const text = value[`${ch}_text`];
        const builtIn = reminder[`built_in_${ch}_text`];
        return (
          <MessageTextField
            key={ch}
            id={`reminder-${ch}`}
            label={`${label} text`}
            value={text}
            onChange={(t) => set({ [`${ch}_text`]: t })}
            channel={ch}
            maxLength={maxLength[ch]}
            variables={variables}
            partsSuffix=" per student"
            rows={ch === "sms" ? 4 : 6}
            error={errors[`${ch}_text`] || (text.trim() ? undefined : "Write the message.")}
            actions={
              builtIn && text !== builtIn ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7"
                  onClick={() => set({ [`${ch}_text`]: builtIn })}
                >
                  <RotateCcw /> Reset to the built-in text
                </Button>
              ) : undefined
            }
          >
            {text.trim() && (
              <div className="bg-muted/40 rounded-md border px-3 py-2">
                <p className="text-muted-foreground mb-1 text-xs">Preview with sample values</p>
                <p className="text-sm whitespace-pre-wrap">{fillSamples(text, reminder.message_variables)}</p>
              </div>
            )}
            <p className="text-muted-foreground text-xs">
              {ch === "sms"
                ? "One SMS per student per step. Sent one by one in the morning, 20–60 seconds apart."
                : "One WhatsApp message per student per step. Sent one by one in the morning, 20–60 seconds apart."}
            </p>
          </MessageTextField>
        );
      })}
    </div>
  );
}

/** Email addresses as chips; type one and press Enter or a comma. */
export function EmailListInput({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [text, setText] = useState("");
  const typed = text.trim().replace(/,$/, "").toLowerCase();
  const invalid = typed !== "" && !EMAIL.test(typed);

  function add() {
    if (!typed || invalid) return;
    if (!value.includes(typed)) onChange([...value, typed]);
    setText("");
  }

  return (
    <div
      className={cn(
        "focus-within:border-ring focus-within:ring-ring/50 flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border px-2 py-1.5 focus-within:ring-3",
        invalid && "border-destructive",
      )}
    >
      {value.map((address) => (
        <span key={address} className="bg-muted inline-flex items-center gap-1 rounded-md py-0.5 pr-1 pl-2 text-xs">
          {address}
          <button
            type="button"
            aria-label={`Remove ${address}`}
            className="text-muted-foreground hover:text-foreground rounded-sm"
            onClick={() => onChange(value.filter((a) => a !== address))}
          >
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      <input
        id={id}
        value={text}
        type="email"
        inputMode="email"
        placeholder={value.length ? "" : "name@example.com"}
        className="min-w-40 flex-1 bg-transparent text-sm outline-none"
        onChange={(e) => {
          const v = e.target.value;
          if (v.endsWith(",") || v.endsWith(" ")) {
            const t = v.slice(0, -1).trim().toLowerCase();
            if (EMAIL.test(t)) {
              if (!value.includes(t)) onChange([...value, t]);
              setText("");
              return;
            }
          }
          setText(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          } else if (e.key === "Backspace" && !text && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={add}
      />
    </div>
  );
}
