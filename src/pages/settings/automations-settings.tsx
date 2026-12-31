import axios from "axios";
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useRole } from "@/context/role";
import { useAutomationOptions, useAutomations, useSaveAutomation } from "@/hooks/use-automations";
import { useEmailTemplates } from "@/hooks/use-email";
import { useLeadActions } from "@/hooks/use-lead-actions";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { apiErrorMessage } from "@/lib/api";
import { automationWhen, stepChip, type StepNames } from "@/lib/automations";
import { hasTextProblem, messageTextProblems } from "@/lib/messages";
import type {
  Automation,
  AutomationBody,
  AutomationOptions,
  AutomationStep,
  AutomationStepType,
  AutomationTrigger,
  FollowupAssignTo,
} from "@/types/automations";
import type { EmailVariable } from "@/types/email";

/** Names for step chips: saved emails and statuses. */
function useStepNames(): StepNames {
  const { can } = useRole();
  const emailsQ = useEmailTemplates(can("email.templates.view"));
  const statusesQ = useLeadStatuses();
  return useMemo(() => {
    const emails = new Map((emailsQ.data ?? []).map((e) => [e.id, e.name]));
    const statuses = new Map((statusesQ.data?.results ?? []).map((s) => [s.id, s.name]));
    return { emailName: (id) => emails.get(id), statusName: (id) => statuses.get(id) };
  }, [emailsQ.data, statusesQ.data]);
}

/**
 * Settings › Automations: "When a call ends with this action or outcome, do
 * these steps." The server runs them; this only sets them up.
 */
export function AutomationsSettingsPanel() {
  const { can } = useRole();
  const canAdd = can("automations.add");
  const canChange = can("automations.change");
  const canDelete = can("automations.delete");
  const listQ = useAutomations();
  const save = useSaveAutomation();
  const names = useStepNames();
  const [editing, setEditing] = useState<Automation | "new" | null>(null);
  const [deleting, setDeleting] = useState<Automation | null>(null);
  const automations = listQ.data ?? [];

  function move(index: number, by: -1 | 1) {
    const ids = automations.map((a) => a.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + by, 0, id);
    save.reorder.mutate(ids);
  }

  function toggle(a: Automation, on: boolean) {
    save.update.mutate(
      { id: a.id, is_active: on },
      {
        onSuccess: () => toast.success(`${a.name} turned ${on ? "on" : "off"}`),
        onError: (e) => toast.error(apiErrorMessage(e, "Could not change the automation")),
      },
    );
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="text-base">Automations</CardTitle>
        {canAdd && (
          <Button variant="outline" size="sm" onClick={() => setEditing("new")}>
            <Plus /> New
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-muted-foreground pb-1 text-sm">
          They run on the server when a call is logged or edited, or a follow-up is completed. Each call runs each
          automation once.
        </p>
        {listQ.isLoading
          ? Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full rounded-lg" />)
          : automations.length === 0 && (
              <p className="text-muted-foreground py-8 text-center text-sm">
                No automations yet. Add one to send a message, add a follow-up or change the status when a call ends
                with an action or outcome.
              </p>
            )}
        {automations.map((a, i) => (
          <div key={a.id} className="flex items-center gap-3 rounded-lg border px-3 py-2.5">
            {canChange && automations.length > 1 && (
              <div className="flex flex-col">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  aria-label={`Move ${a.name} up`}
                  disabled={i === 0 || save.reorder.isPending}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6"
                  aria-label={`Move ${a.name} down`}
                  disabled={i === automations.length - 1 || save.reorder.isPending}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown />
                </Button>
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <Zap className="size-3.5 shrink-0 text-yellow-600" />
                {a.name}
              </p>
              <p className="text-muted-foreground text-xs">{automationWhen(a)}</p>
              <div className="flex flex-wrap gap-1">
                {a.steps.map((s, j) => (
                  <Badge key={j} variant="outline" className="font-normal">
                    {stepChip(s, names)}
                  </Badge>
                ))}
              </div>
            </div>
            <label className="flex shrink-0 items-center gap-2 text-sm">
              <Switch
                checked={a.is_active}
                disabled={!canChange || save.update.isPending}
                onCheckedChange={(on) => toggle(a, on)}
                aria-label={`${a.name} on`}
              />
              {a.is_active ? "On" : "Off"}
            </label>
            {(canChange || canDelete) && (
              <div className="flex shrink-0 gap-1">
                {canChange && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    aria-label={`Edit ${a.name}`}
                    onClick={() => setEditing(a)}
                  >
                    <Pencil />
                  </Button>
                )}
                {canDelete && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive size-8"
                    aria-label={`Delete ${a.name}`}
                    onClick={() => setDeleting(a)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            )}
          </div>
        ))}
      </CardContent>

      <Dialog open={editing != null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {editing != null && (
            <AutomationForm automation={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleting != null} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this automation?</AlertDialogTitle>
            <AlertDialogDescription>
              "{deleting?.name}" stops running. Its past runs stay in the leads' history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              onClick={() => {
                if (deleting) save.remove.mutate(deleting.id);
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

/* ------------------------------------------------------------ the editor */

/** A step row as typed: numbers stay strings until saving. */
interface DraftStep {
  key: number;
  type: AutomationStepType;
  unit: "days" | "hours";
  amount: string;
  time: string;
  purpose: string;
  assign_to: FollowupAssignTo;
  template: string;
  text: string;
  status: string;
}

let nextKey = 1;

function draftOf(step: AutomationStep | null, type: AutomationStepType): DraftStep {
  const d: DraftStep = {
    key: nextKey++,
    type,
    unit: "days",
    amount: "1",
    time: "",
    purpose: "",
    assign_to: "counselor",
    template: "",
    text: "",
    status: "",
  };
  if (!step) return d;
  switch (step.type) {
    case "followup":
      return {
        ...d,
        unit: step.hours != null ? "hours" : "days",
        amount: String(step.hours ?? step.days ?? 1),
        time: step.time ?? "",
        purpose: step.purpose ?? "",
        assign_to: step.assign_to ?? "counselor",
      };
    case "email":
      return { ...d, template: String(step.template) };
    case "sms":
    case "whatsapp":
      return { ...d, text: step.text };
    case "status":
      return { ...d, status: String(step.status) };
  }
}

function stepOf(d: DraftStep): AutomationStep {
  switch (d.type) {
    case "followup":
      return d.unit === "hours"
        ? { type: "followup", hours: Number(d.amount), purpose: d.purpose.trim(), assign_to: d.assign_to }
        : {
            type: "followup",
            days: Number(d.amount),
            time: d.time || null,
            purpose: d.purpose.trim(),
            assign_to: d.assign_to,
          };
    case "email":
      return { type: "email", template: Number(d.template) };
    case "sms":
    case "whatsapp":
      return { type: d.type, text: d.text };
    case "status":
      return { type: "status", status: Number(d.status) };
  }
}

/** Why a step can't be saved yet, or "". */
function stepProblem(d: DraftStep, options: AutomationOptions | undefined, known: Set<string> | null): string {
  switch (d.type) {
    case "followup": {
      const n = Number(d.amount);
      const max = d.unit === "hours" ? (options?.followup.max_hours ?? 72) : (options?.followup.max_days ?? 90);
      const min = d.unit === "hours" ? 1 : 0;
      if (d.amount.trim() === "" || !Number.isInteger(n) || n < min || n > max)
        return `${d.unit === "hours" ? "Hours" : "Days"} must be from ${min} to ${max}.`;
      return "";
    }
    case "email":
      return d.template ? "" : "Pick a saved email.";
    case "sms":
    case "whatsapp": {
      if (!d.text.trim()) return "Write the message.";
      const max = options?.channels[d.type].max_length ?? (d.type === "sms" ? 1000 : 4000);
      return hasTextProblem(messageTextProblems(d.text, known, max)) ? "Fix the message." : "";
    }
    case "status":
      return d.status ? "" : "Pick a status.";
  }
}

interface FormErrors {
  name?: string;
  action?: string;
  status?: string;
  steps?: string;
  step: Record<number, string>;
  other?: string;
}

function firstText(value: unknown): string {
  if (Array.isArray(value)) return firstText(value[0]);
  if (value && typeof value === "object") return firstText(Object.values(value)[0]);
  return value == null ? "" : String(value);
}

/** The 400's fields; steps come as a list (the whole list) or {"0": [...]} (per row). */
function errorsOf(e: unknown): FormErrors | null {
  if (!axios.isAxiosError(e) || e.response?.status !== 400) return null;
  const data = e.response.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const out: FormErrors = { step: {} };
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (key === "steps") {
      if (value && typeof value === "object" && !Array.isArray(value)) {
        for (const [i, msg] of Object.entries(value as Record<string, unknown>)) out.step[Number(i)] = firstText(msg);
      } else out.steps = firstText(value);
    } else if (key === "name" || key === "action" || key === "status") out[key] = firstText(value);
    else out.other = [out.other, firstText(value)].filter(Boolean).join(" ");
  }
  return out;
}

function AutomationForm({ automation, onClose }: { automation: Automation | null; onClose: () => void }) {
  const save = useSaveAutomation();
  const optionsQ = useAutomationOptions();
  const options = optionsQ.data;
  const actionsQ = useLeadActions();
  const statusesQ = useLeadStatuses();
  const emailsQ = useEmailTemplates();

  const [name, setName] = useState(automation?.name ?? "");
  const [trigger, setTrigger] = useState<AutomationTrigger>(automation?.trigger ?? "action");
  const [action, setAction] = useState(automation?.action != null ? String(automation.action) : "");
  const [status, setStatus] = useState(automation?.status != null ? String(automation.status) : "");
  const [steps, setSteps] = useState<DraftStep[]>(() =>
    (automation?.steps ?? []).map((s) => draftOf(s, s.type)),
  );
  const [errors, setErrors] = useState<FormErrors>({ step: {} });

  const variables: EmailVariable[] = useMemo(() => options?.variables ?? [], [options]);
  const known = useMemo(() => (variables.length ? new Set(variables.map((v) => v.key)) : null), [variables]);
  const maxSteps = options?.max_steps ?? 10;
  const actions = actionsQ.data ?? [];
  const statuses = (statusesQ.data?.results ?? []).filter((s) => s.is_active || String(s.id) === status);
  const stepStatuses = (statusesQ.data?.results ?? []).filter((s) => s.is_active);
  const emails = emailsQ.data ?? [];
  const pending = save.create.isPending || save.update.isPending;

  const problems = steps.map((d) => stepProblem(d, options, known));
  const target = trigger === "action" ? action : status;
  const canSave = name.trim() !== "" && target !== "" && steps.length > 0 && problems.every((p) => !p) && !pending;

  function patch(key: number, change: Partial<DraftStep>) {
    setSteps((all) => all.map((d) => (d.key === key ? { ...d, ...change } : d)));
    // Row errors are by position; any change to a row makes its server error stale.
    setErrors((e) => {
      const i = steps.findIndex((d) => d.key === key);
      if (!(i in e.step)) return e;
      const step = { ...e.step };
      delete step[i];
      return { ...e, step };
    });
  }

  function moveStep(i: number, by: -1 | 1) {
    setSteps((all) => {
      const next = [...all];
      const [d] = next.splice(i, 1);
      next.splice(i + by, 0, d);
      return next;
    });
    setErrors((e) => ({ ...e, step: {} }));
  }

  function removeStep(i: number) {
    setSteps((all) => all.filter((_, j) => j !== i));
    setErrors((e) => ({ ...e, step: {} }));
  }

  function submit() {
    if (!canSave) return;
    const body: AutomationBody = {
      name: name.trim(),
      trigger,
      ...(trigger === "action" ? { action: Number(action), status: null } : { status: Number(status), action: null }),
      steps: steps.map(stepOf),
    };
    const onError = (e: unknown) => {
      const fields = errorsOf(e);
      if (fields) {
        setErrors(fields);
        if (fields.other) toast.error(fields.other);
      } else toast.error(apiErrorMessage(e, "Could not save the automation"));
    };
    if (automation) {
      save.update.mutate(
        { id: automation.id, ...body },
        {
          onSuccess: () => {
            toast.success("Automation saved");
            onClose();
          },
          onError,
        },
      );
    } else {
      save.create.mutate({ ...body, is_active: true }, { onSuccess: onClose, onError });
    }
  }

  const triggerOptions = options?.triggers ?? [
    { value: "action" as const, label: "Action picked" },
    { value: "status" as const, label: "Call outcome (status)" },
  ];

  return (
    <>
      <DialogHeader>
        <DialogTitle>{automation ? "Edit automation" : "New automation"}</DialogTitle>
        <DialogDescription>When a call ends with this action or outcome, do these steps in order.</DialogDescription>
      </DialogHeader>

      <form
        id="automation-form"
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="automation-name" required>
            Name
          </Label>
          <Input
            id="automation-name"
            value={name}
            maxLength={100}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((x) => ({ ...x, name: undefined }));
            }}
            placeholder="e.g. Switched off"
            aria-invalid={errors.name ? true : undefined}
            autoFocus
          />
          {errors.name && <p className="text-destructive text-xs">{errors.name}</p>}
        </div>

        <div className="grid gap-2">
          <Label required>When</Label>
          <Segmented
            label="When"
            value={trigger}
            onChange={(t) => {
              setTrigger(t);
              setErrors((x) => ({ ...x, action: undefined, status: undefined }));
            }}
            options={triggerOptions.map((t) => ({
              value: t.value,
              label: t.value === "action" ? "Action" : "Call outcome",
              title: t.label,
            }))}
            className="w-fit"
          />
          {trigger === "action" ? (
            <Select
              value={action || undefined}
              onValueChange={(v) => {
                setAction(v);
                setErrors((x) => ({ ...x, action: undefined }));
              }}
            >
              <SelectTrigger aria-label="Action" className="w-full sm:w-80" aria-invalid={errors.action ? true : undefined}>
                <SelectValue placeholder="Pick the action" />
              </SelectTrigger>
              <SelectContent>
                {actions.map((a) => (
                  <SelectItem key={a.id} value={String(a.id)}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Select
              value={status || undefined}
              onValueChange={(v) => {
                setStatus(v);
                setErrors((x) => ({ ...x, status: undefined }));
              }}
            >
              <SelectTrigger aria-label="Outcome" className="w-full sm:w-80" aria-invalid={errors.status ? true : undefined}>
                <SelectValue placeholder="Pick the outcome" />
              </SelectTrigger>
              <SelectContent>
                {statuses.map((s) => (
                  <SelectItem key={s.id} value={String(s.id)}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {(trigger === "action" ? errors.action : errors.status) && (
            <p className="text-destructive text-xs">{trigger === "action" ? errors.action : errors.status}</p>
          )}
          {trigger === "status" && (
            <p className="text-muted-foreground text-xs">
              Don't add a follow-up step to a "Call not received" automation: the Call not received chip already adds
              one.
            </p>
          )}
        </div>

        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <Label required>Then</Label>
            <span className="text-muted-foreground text-xs">
              {steps.length} / {maxSteps} steps
            </span>
          </div>
          {steps.length === 0 && (
            <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-4 text-center text-sm">
              Add at least one step.
            </p>
          )}
          {steps.map((d, i) => (
            <StepRow
              key={d.key}
              draft={d}
              index={i}
              count={steps.length}
              options={options}
              variables={variables}
              emails={emails}
              statuses={stepStatuses}
              problem={problems[i]}
              error={errors.step[i]}
              onChange={(change) => patch(d.key, change)}
              onMove={(by) => moveStep(i, by)}
              onRemove={() => removeStep(i)}
            />
          ))}
          {errors.steps && <p className="text-destructive text-xs">{errors.steps}</p>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="outline" size="sm" className="w-fit" disabled={steps.length >= maxSteps}>
                <Plus /> Add step
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {(options?.step_types ?? []).map((t) => {
                const channel = t.value === "sms" || t.value === "whatsapp" ? options?.channels[t.value] : null;
                const off = channel != null && !channel.ready;
                return (
                  <DropdownMenuItem
                    key={t.value}
                    disabled={off}
                    onSelect={() => {
                      setSteps((all) => [...all, draftOf(null, t.value)]);
                      setErrors((x) => ({ ...x, steps: undefined }));
                    }}
                    className="flex-col items-start gap-0"
                  >
                    {t.label}
                    {off && (
                      <span className="text-muted-foreground text-xs">
                        {t.label} isn't set up yet (Settings › SMS and WhatsApp)
                      </span>
                    )}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </form>

      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button type="submit" form="automation-form" variant="brand" loading={pending} disabled={!canSave}>
          Save
        </Button>
      </DialogFooter>
    </>
  );
}

function StepRow({
  draft: d,
  index,
  count,
  options,
  variables,
  emails,
  statuses,
  problem,
  error,
  onChange,
  onMove,
  onRemove,
}: {
  draft: DraftStep;
  index: number;
  count: number;
  options: AutomationOptions | undefined;
  variables: EmailVariable[];
  emails: { id: number; name: string }[];
  statuses: { id: number; name: string }[];
  problem: string;
  error?: string;
  onChange: (change: Partial<DraftStep>) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const label = options?.step_types.find((t) => t.value === d.type)?.label ?? d.type;
  const channel = d.type === "sms" || d.type === "whatsapp" ? options?.channels[d.type] : null;
  // Message steps show their own warnings; others show what's missing once something was typed.
  const showProblem = problem && d.type === "followup";

  return (
    <div className="space-y-3 rounded-lg border p-3" aria-invalid={error ? true : undefined}>
      <div className="flex items-center gap-2">
        <span className="bg-muted text-muted-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium">
          {index + 1}
        </span>
        <span className="text-sm font-medium">{label}</span>
        {channel && !channel.ready && <Badge variant="warning">{label} isn't set up yet</Badge>}
        <div className="ml-auto flex gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={`Move step ${index + 1} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            <ArrowUp />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={`Move step ${index + 1} down`}
            disabled={index === count - 1}
            onClick={() => onMove(1)}
          >
            <ArrowDown />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-destructive size-7"
            aria-label={`Remove step ${index + 1}`}
            onClick={onRemove}
          >
            <X />
          </Button>
        </div>
      </div>

      {d.type === "followup" && (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span>In</span>
            <Input
              type="number"
              aria-label={d.unit === "hours" ? "Hours" : "Days"}
              min={d.unit === "hours" ? 1 : 0}
              max={d.unit === "hours" ? (options?.followup.max_hours ?? 72) : (options?.followup.max_days ?? 90)}
              value={d.amount}
              onChange={(e) => onChange({ amount: e.target.value })}
              className="h-8 w-20"
            />
            <Select
              value={d.unit}
              onValueChange={(v) => onChange({ unit: v as DraftStep["unit"], ...(v === "hours" ? { time: "" } : {}) })}
            >
              <SelectTrigger aria-label="Days or hours" className="h-8 w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="days">days</SelectItem>
                <SelectItem value="hours">hours</SelectItem>
              </SelectContent>
            </Select>
            {d.unit === "days" && (
              <>
                <span>at</span>
                <Input
                  type="time"
                  aria-label="Time"
                  value={d.time}
                  onChange={(e) => onChange({ time: e.target.value })}
                  className="h-8 w-32"
                />
                {d.time ? (
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-foreground text-xs underline-offset-2 hover:underline"
                    onClick={() => onChange({ time: "" })}
                  >
                    Any time
                  </button>
                ) : (
                  <span className="text-muted-foreground text-xs">Any time</span>
                )}
              </>
            )}
          </div>
          {showProblem && <p className="text-destructive text-xs">{problem}</p>}
          {d.unit === "days" && (
            <p className="text-muted-foreground text-xs">
              0 days = the same day (tomorrow if the time has passed). A Saturday moves to Sunday.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Input
              aria-label="Purpose"
              placeholder="Purpose, e.g. Call again"
              maxLength={500}
              value={d.purpose}
              onChange={(e) => onChange({ purpose: e.target.value })}
              className="h-9"
            />
            <Select value={d.assign_to} onValueChange={(v) => onChange({ assign_to: v as FollowupAssignTo })}>
              <SelectTrigger aria-label="For" className="h-9 w-full sm:w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(
                  options?.followup.assign_to ?? [
                    { value: "counselor" as const, label: "Lead's counselor" },
                    { value: "caller" as const, label: "Who logged the call" },
                  ]
                ).map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    For {o.label.charAt(0).toLowerCase() + o.label.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {d.type === "email" && (
        <Select value={d.template || undefined} onValueChange={(v) => onChange({ template: v })}>
          <SelectTrigger aria-label="Saved email" className="w-full sm:w-80">
            <SelectValue placeholder="Pick a saved email" />
          </SelectTrigger>
          <SelectContent>
            {emails.length === 0 ? (
              <p className="text-muted-foreground px-2 py-1.5 text-sm">No saved emails yet.</p>
            ) : (
              emails.map((e) => (
                <SelectItem key={e.id} value={String(e.id)}>
                  {e.name}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      )}

      {(d.type === "sms" || d.type === "whatsapp") && (
        <MessageTextField
          id={`automation-step-${d.key}`}
          label="Text"
          value={d.text}
          onChange={(text) => onChange({ text })}
          channel={d.type}
          maxLength={channel?.max_length ?? (d.type === "sms" ? 1000 : 4000)}
          variables={variables}
          onPickSaved={(t) => onChange({ text: t.text })}
          rows={4}
          placeholder="Hi {{first_name}}, we tried to call you. When can we talk?"
        />
      )}

      {d.type === "status" && (
        <div className="grid gap-1.5">
          <Select value={d.status || undefined} onValueChange={(v) => onChange({ status: v })}>
            <SelectTrigger aria-label="Status" className="w-full sm:w-80">
              <SelectValue placeholder="Pick a status" />
            </SelectTrigger>
            <SelectContent>
              {statuses.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-muted-foreground text-xs">Changes the lead's status.</p>
        </div>
      )}

      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  );
}
