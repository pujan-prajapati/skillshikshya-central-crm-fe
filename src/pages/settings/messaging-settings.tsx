import axios from "axios";
import { ChevronDown, MessageCircle, MessageSquareText } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "@/components/states/error-state";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/context/auth";
import { useMessagingSettings, useSaveMessagingSettings, useTestMessaging } from "@/hooks/use-system-settings";
import { apiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import type {
  MessagingKey,
  MessagingSettings,
  MessagingTestResult,
  MessagingValue,
  SmsProviderSettings,
  WhatsAppProviderSettings,
} from "@/types/system-settings";
import { FieldError, LastSaved, ResultLine } from "./system-settings-parts";

type Channel = "sms" | "whatsapp";

/** The inputs of one card, as typed. delay_ms is kept as text while typing. */
interface CardForm {
  endpoint: string;
  api_key: string;
  nt_sender_id: string;
  ncell_sender_id: string;
  delay_ms: string;
}

const DELAY_MAX = 60_000;
const SENDER_ID = /^[A-Za-z0-9 ._-]*$/;
const TEST_TEXT_MAX = 1000;

const CHANNELS: Record<Channel, { title: string; provider: string; icon: typeof MessageCircle; test: string }> = {
  sms: { title: "SMS", provider: "Easy Service", icon: MessageSquareText, test: "Send test SMS" },
  whatsapp: { title: "WhatsApp", provider: "Branding Beam", icon: MessageCircle, test: "Send test WhatsApp" },
};

function formOf(channel: Channel, data: MessagingSettings): CardForm {
  if (channel === "sms") {
    const s = data.sms;
    return {
      endpoint: s.endpoint.saved,
      api_key: "",
      nt_sender_id: s.nt_sender_id.saved,
      ncell_sender_id: s.ncell_sender_id.saved,
      delay_ms: "",
    };
  }
  const w = data.whatsapp;
  return {
    endpoint: w.endpoint.saved,
    api_key: "",
    nt_sender_id: "",
    ncell_sender_id: "",
    delay_ms: w.delay_ms.saved == null ? "" : String(w.delay_ms.saved),
  };
}

/** The card's section for PUT / test, in the server's shape. A blank api_key keeps the saved one. */
function sectionOf(channel: Channel, form: CardForm) {
  const common = { endpoint: form.endpoint.trim(), api_key: form.api_key.trim() };
  if (channel === "sms") {
    return { ...common, nt_sender_id: form.nt_sender_id.trim(), ncell_sender_id: form.ncell_sender_id.trim() };
  }
  return { ...common, delay_ms: form.delay_ms.trim() === "" ? null : Number(form.delay_ms) };
}

function check(channel: Channel, form: CardForm): Record<string, string> {
  const e: Record<string, string> = {};
  const endpoint = form.endpoint.trim();
  if (endpoint && !/^https:\/\/\S+$/i.test(endpoint)) e.endpoint = "Use an https:// link.";
  if (/\s/.test(form.api_key.trim())) e.api_key = "An API key can't have spaces in it.";
  if (channel === "sms") {
    for (const key of ["nt_sender_id", "ncell_sender_id"] as const) {
      const v = form[key].trim();
      if (v.length > 30) e[key] = "Use at most 30 characters.";
      else if (!SENDER_ID.test(v)) e[key] = "Use letters, numbers, spaces, dots, hyphens and underscores.";
    }
  } else {
    const d = form.delay_ms.trim();
    if (d !== "" && (!/^\d+$/.test(d) || Number(d) > DELAY_MAX)) e.delay_ms = "Enter a number from 0 to 60000.";
  }
  return e;
}

/** First message of a DRF error value: ["msg"], "msg" or a nested object. */
function firstText(value: unknown): string {
  if (Array.isArray(value)) return firstText(value[0]);
  if (value && typeof value === "object") return firstText(Object.values(value)[0]);
  return value == null ? "" : String(value);
}

/**
 * A 400 from save or test: field errors come nested under the channel
 * ({sms: {endpoint: [...]}}); `to` and `text` are top level; anything else is
 * one message for the card.
 */
function errorsOf(err: unknown, channel: Channel): { fields: Record<string, string>; message: string | null } {
  const data = axios.isAxiosError(err) ? err.response?.data : null;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return { fields: {}, message: apiErrorMessage(err, "Something went wrong") };
  }
  const d = data as Record<string, unknown>;
  const fields: Record<string, string> = {};
  const section = d[channel];
  if (section && typeof section === "object" && !Array.isArray(section)) {
    for (const [key, value] of Object.entries(section as Record<string, unknown>)) {
      fields[key === "non_field_errors" ? "api_key_clear" : key] = firstText(value);
    }
  }
  for (const key of ["to", "text"]) if (d[key] != null) fields[key] = firstText(d[key]);
  const message = firstText(d.detail ?? d.non_field_errors ?? d.channel) || null;
  if (!message && !Object.keys(fields).length) return { fields, message: apiErrorMessage(err, "Something went wrong") };
  return { fields, message };
}

/** Settings › SMS and WhatsApp: the provider accounts, for the whole CRM. Admins only. */
export function MessagingSettingsPanel() {
  const query = useMessagingSettings();

  if (query.isLoading) {
    return (
      <div className="space-y-4">
        {[0, 1].map((i) => (
          <Card key={i}>
            <CardContent className="space-y-3 py-6">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-9 w-full" />
              <Skeleton className="h-9 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }
  if (query.isError || !query.data) {
    return (
      <ErrorState
        description={apiErrorMessage(query.error, "Couldn't load these settings.")}
        onRetry={() => void query.refetch()}
      />
    );
  }
  const data = query.data;
  return (
    <div className="space-y-4">
      <p className="text-muted-foreground text-sm">
        Any field left blank uses the server's value. A change applies to the next message sent.
      </p>
      {/* Collapsible; the first is open. A closed card keeps what was typed in it. */}
      <ChannelCard channel="sms" data={data} defaultOpen />
      <ChannelCard channel="whatsapp" data={data} />
      <div className="flex justify-end">
        <LastSaved at={data.updated_at} by={data.updated_by_name} />
      </div>
    </div>
  );
}

function ChannelCard({
  channel,
  data,
  defaultOpen = false,
}: {
  channel: Channel;
  data: MessagingSettings;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const { user } = useAuth();
  const save = useSaveMessagingSettings();
  const test = useTestMessaging();
  const info = CHANNELS[channel];
  const settings: SmsProviderSettings | WhatsAppProviderSettings = data[channel];
  const [form, setForm] = useState<CardForm>(() => formOf(channel, data));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [to, setTo] = useState(user?.phone ?? "");
  const [text, setText] = useState("");
  const [testError, setTestError] = useState<string | null>(null);
  const [result, setResult] = useState<MessagingTestResult | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  function set(key: keyof CardForm, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
    setResult(null);
    setTestError(null);
  }

  function failed(err: unknown, what: string) {
    const { fields, message } = errorsOf(err, channel);
    setErrors(fields);
    if (message) toast.error(message);
    else if (Object.keys(fields).length) toast.error("Please fix the errors and try again.");
    else toast.error(what);
  }

  function onSave(event: React.FormEvent) {
    event.preventDefault();
    const e = check(channel, form);
    setErrors(e);
    if (Object.keys(e).length) {
      toast.error("Please fix the errors and try again.");
      return;
    }
    save.mutate(
      { [channel]: sectionOf(channel, form) },
      {
        onSuccess: (next) => {
          // Refresh this card from the answer; the key box is emptied. The other card keeps its edits.
          setForm(formOf(channel, next));
          toast.success(`${info.title} settings saved`);
        },
        onError: (err) => failed(err, "Couldn't save the settings"),
      },
    );
  }

  function onRemoveKey() {
    save.mutate(
      { [channel]: { api_key_clear: true } },
      {
        onSuccess: () => {
          setForm((f) => ({ ...f, api_key: "" }));
          toast.success("Saved key removed");
        },
        onError: (err) => failed(err, "Couldn't remove the key"),
      },
    );
  }

  function onTest() {
    const e = check(channel, form);
    if (!to.trim()) e.to = "Enter a mobile number.";
    setErrors(e);
    setResult(null);
    setTestError(null);
    if (Object.keys(e).length) {
      toast.error("Please fix the errors and try again.");
      return;
    }
    test.mutate(
      { channel, to: to.trim(), text: text.trim(), [channel]: sectionOf(channel, form) },
      {
        onSuccess: setResult,
        onError: (err) => {
          const { fields, message } = errorsOf(err, channel);
          setErrors(fields);
          setTestError(message ?? (Object.keys(fields).length ? null : "Couldn't send the test message."));
        },
      },
    );
  }

  const Icon = info.icon;
  const busy = save.isPending || test.isPending;

  return (
    <Card>
      <CardHeader>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${channel}-settings`}
          onClick={() => setOpen((o) => !o)}
          className="-mx-2 -my-1 flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1 text-left"
        >
          <div className="flex items-center gap-2">
            <Icon className="text-muted-foreground size-4" />
            <CardTitle className="text-base">
              {info.title} <span className="text-muted-foreground font-normal">({info.provider})</span>
            </CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {settings.ready ? (
              <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700">
                Ready
              </Badge>
            ) : (
              <Badge variant="secondary">Not set up</Badge>
            )}
            <ChevronDown
              className={cn("text-muted-foreground size-4 transition-transform", open && "rotate-180")}
            />
          </div>
        </button>
      </CardHeader>
      <CardContent id={`${channel}-settings`} hidden={!open}>
        <form onSubmit={onSave} noValidate className="space-y-4">
          <TextSetting
            id={`${channel}-endpoint`}
            label="Endpoint"
            type="url"
            value={form.endpoint}
            onChange={(v) => set("endpoint", v)}
            setting={settings.endpoint}
            error={errors.endpoint}
          />

          <KeySetting
            id={`${channel}-key`}
            value={form.api_key}
            onChange={(v) => set("api_key", v)}
            setting={settings.api_key}
            error={errors.api_key || errors.api_key_clear}
            onRemove={() => setConfirmRemove(true)}
            disabled={busy}
          />

          {channel === "sms" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextSetting
                id="sms-nt-sender"
                label="NT sender ID"
                value={form.nt_sender_id}
                onChange={(v) => set("nt_sender_id", v)}
                setting={(settings as SmsProviderSettings).nt_sender_id}
                error={errors.nt_sender_id}
                maxLength={30}
              />
              <TextSetting
                id="sms-ncell-sender"
                label="Ncell sender ID"
                value={form.ncell_sender_id}
                onChange={(v) => set("ncell_sender_id", v)}
                setting={(settings as SmsProviderSettings).ncell_sender_id}
                error={errors.ncell_sender_id}
                maxLength={30}
              />
              <p className="text-muted-foreground -mt-2 text-xs sm:col-span-2">
                The sender names approved with Nepal Telecom and Ncell.
              </p>
            </div>
          ) : (
            <DelaySetting
              value={form.delay_ms}
              onChange={(v) => set("delay_ms", v)}
              setting={(settings as WhatsAppProviderSettings).delay_ms}
              error={errors.delay_ms}
            />
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button loading={save.isPending} type="submit" variant="brand" disabled={busy}>
              Save {info.title}
            </Button>
          </div>

          <div className="space-y-3 border-t pt-4">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,220px)_1fr]">
              <div className="grid gap-2">
                <Label htmlFor={`${channel}-test-to`} required>
                  Send a test to
                </Label>
                <Input
                  id={`${channel}-test-to`}
                  type="tel"
                  inputMode="tel"
                  autoComplete="off"
                  placeholder={channel === "sms" ? "98XXXXXXXX" : "98XXXXXXXX or +44…"}
                  aria-invalid={!!errors.to}
                  value={to}
                  onChange={(e) => {
                    setTo(e.target.value);
                    setErrors((er) => ({ ...er, to: "" }));
                    setResult(null);
                    setTestError(null);
                  }}
                />
                <FieldError text={errors.to} />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${channel}-test-text`}>Message (optional)</Label>
                <Input
                  id={`${channel}-test-text`}
                  autoComplete="off"
                  maxLength={TEST_TEXT_MAX}
                  placeholder="This is a test message from the CRM Settings page…"
                  aria-invalid={!!errors.text}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setErrors((er) => ({ ...er, text: "" }));
                  }}
                />
                <FieldError text={errors.text} />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button loading={test.isPending} type="button" variant="outline" onClick={onTest} disabled={busy}>
                {info.test}
              </Button>
              <p className="text-muted-foreground text-xs">
                {test.isPending
                  ? "Sending… this can take up to 35 seconds."
                  : "Sends one real message, and the provider charges for it. Uses the form above as typed, without saving it."}
              </p>
            </div>
            {result && <TestResult channel={channel} result={result} />}
            {testError && <ResultLine ok={false}>{testError}</ResultLine>}
          </div>
        </form>
      </CardContent>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove the saved {info.title} key?</AlertDialogTitle>
            <AlertDialogDescription>
              {info.title} will use the server's key instead. If the server has none, {info.title} stops sending until
              a key is saved again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive hover:bg-destructive/90 text-white" onClick={onRemoveKey}>
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function TestResult({ channel, result }: { channel: Channel; result: MessagingTestResult }) {
  if (!result.ok) {
    const maybeSent = /may still have been sent/i.test(result.error ?? "");
    return (
      <ResultLine ok={false}>
        {result.error || "The provider refused the message."}
        {maybeSent && " Check the phone before testing again."}
      </ResultLine>
    );
  }
  const extra =
    channel === "sms" && result.parts != null && result.cost != null
      ? ` · ${result.parts} SMS, cost ${result.cost}`
      : "";
  return <ResultLine ok>{`Sent in ${result.ms} ms${extra}.`}</ResultLine>;
}

/** Hint under a value field: where the value in use comes from when the box is blank. */
function hintOf(value: string, setting: MessagingValue<string | number | null>): string | null {
  if (value.trim() !== "") return null;
  const savedBlank = setting.saved === "" || setting.saved == null;
  if (!savedBlank) return "Blank uses the server's value, if it has one.";
  if (setting.source === "server") return "Using the server's value.";
  return "Not set.";
}

function TextSetting({
  id,
  label,
  type = "text",
  value,
  onChange,
  setting,
  error,
  maxLength,
}: {
  id: string;
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  setting: MessagingValue;
  error?: string;
  maxLength?: number;
}) {
  const hint = hintOf(value, setting);
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type={type}
        autoComplete="off"
        spellCheck={false}
        maxLength={maxLength}
        placeholder={setting.saved === "" ? setting.in_use : ""}
        aria-invalid={!!error}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? <FieldError text={error} /> : hint && <p className="text-muted-foreground text-xs">{hint}</p>}
    </div>
  );
}

function KeySetting({
  id,
  value,
  onChange,
  setting,
  error,
  onRemove,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  setting: MessagingKey;
  error?: string;
  onRemove: () => void;
  disabled: boolean;
}) {
  const placeholder = setting.saved
    ? "•••••••• saved. Leave blank to keep it."
    : setting.set
      ? "Using the server's key. Type one to replace it here."
      : "Not set";
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>API key</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          type="password"
          autoComplete="new-password"
          spellCheck={false}
          placeholder={placeholder}
          aria-invalid={!!error}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {setting.saved && (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:text-destructive shrink-0"
            onClick={onRemove}
            disabled={disabled}
          >
            Remove saved key
          </Button>
        )}
      </div>
      <FieldError text={error} />
    </div>
  );
}

function DelaySetting({
  value,
  onChange,
  setting,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  setting: MessagingValue<number | null>;
  error?: string;
}) {
  const blankHint = value.trim() === "" ? ` Blank uses the server's value (${setting.in_use ?? 1500}).` : "";
  return (
    <div className="grid gap-2 sm:w-64">
      <Label htmlFor="whatsapp-delay">Typing delay (ms)</Label>
      <Input
        id="whatsapp-delay"
        type="number"
        inputMode="numeric"
        min={0}
        max={DELAY_MAX}
        step={100}
        placeholder={setting.saved == null && setting.in_use != null ? String(setting.in_use) : ""}
        aria-invalid={!!error}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {error ? (
        <FieldError text={error} />
      ) : (
        <p className="text-muted-foreground text-xs">
          How long WhatsApp shows "typing…" before each message.{blankHint}
        </p>
      )}
    </div>
  );
}
