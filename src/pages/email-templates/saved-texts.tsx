/** Email templates › Saved texts: reusable SMS / WhatsApp texts. Pick one on the left, change it on the right. */
import { MessageSquareText, Plus, Search, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useEmailVariables } from "@/hooks/use-email";
import {
  useDeleteMessageTemplate,
  useMessageChannels,
  useMessageTemplates,
  useSaveMessageTemplate,
} from "@/hooks/use-messages";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDate } from "@/lib/leads-format";
import { fillSamples, hasTextProblem, messageTextProblems } from "@/lib/messages";
import { cn } from "@/lib/utils";
import type { MessageChannel, MessageTemplate } from "@/types/messages";

type Selected = number | "new" | null;
type ChannelPick = MessageChannel | "";
type Filter = "all" | MessageChannel;

const CHANNEL_CHOICES: { value: "sms" | "whatsapp" | "both"; label: string }[] = [
  { value: "sms", label: "SMS" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "both", label: "Both" },
];

interface Draft {
  name: string;
  channel: ChannelPick;
  text: string;
}
const EMPTY: Draft = { name: "", channel: "sms", text: "" };

function draftOf(t?: MessageTemplate): Draft {
  return t ? { name: t.name, channel: t.channel, text: t.text } : EMPTY;
}

export function SavedTexts() {
  const { can } = useRole();
  const templatesQ = useMessageTemplates();
  const templates = useMemo(() => templatesQ.data ?? [], [templatesQ.data]);
  const channelsQ = useMessageChannels();
  const variablesQ = useEmailVariables();
  const variables = useMemo(() => variablesQ.data ?? [], [variablesQ.data]);
  const save = useSaveMessageTemplate();
  const remove = useDeleteMessageTemplate();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<Selected>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [baseline, setBaseline] = useState<Draft>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [askLeave, setAskLeave] = useState<null | (() => void)>(null);
  const [askDelete, setAskDelete] = useState(false);

  const current = typeof selected === "number" ? templates.find((t) => t.id === selected) : undefined;
  const isNew = selected === "new";
  const editable = isNew ? can("messages.templates.add") : can("messages.templates.change");
  const dirty = JSON.stringify(draft) !== JSON.stringify(baseline);

  // A text for both is held to the SMS limit.
  const smsMax = channelsQ.data?.sms.max_length ?? 1000;
  const waMax = channelsQ.data?.whatsapp.max_length ?? 4000;
  const maxLength = draft.channel === "whatsapp" ? waMax : smsMax;
  const known = useMemo(() => (variables.length ? new Set(variables.map((v) => v.key)) : null), [variables]);
  const problems = messageTextProblems(draft.text, known, maxLength);

  function open(next: Selected, t?: MessageTemplate) {
    setSelected(next);
    setDraft(draftOf(t));
    setBaseline(draftOf(t));
    setErrors({});
  }

  function guard(then: () => void) {
    if (selected != null && dirty) setAskLeave(() => then);
    else then();
  }

  // The most used text opens first, once the list is in.
  const [started, setStarted] = useState(false);
  if (!started && templatesQ.isSuccess) {
    setStarted(true);
    if (selected == null && templates.length > 0) open(templates[0].id, templates[0]);
  }

  const q = search.trim().toLowerCase();
  const shown = templates.filter(
    (t) =>
      (filter === "all" || t.channel === "" || t.channel === filter) &&
      (!q || t.name.toLowerCase().includes(q) || t.text.toLowerCase().includes(q)),
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editable) return;
    save.mutate(
      { id: current?.id, name: draft.name.trim(), channel: draft.channel, text: draft.text },
      {
        onSuccess: (t) => {
          setSelected(t.id);
          setDraft(draftOf(t));
          setBaseline(draftOf(t));
          setErrors({});
        },
        onError: (err) => {
          const fields = fieldErrorsOf(err);
          setErrors(fields);
          if (Object.keys(fields).length === 0) toast.error(apiErrorMessage(err, "Could not save the text"));
        },
      },
    );
  }

  const canAdd = can("messages.templates.add");

  return (
    <>
      <div className="bg-card grid overflow-hidden rounded-lg border lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside className="border-b lg:border-r lg:border-b-0">
          <div className="space-y-2 border-b p-3">
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="text-muted-foreground absolute top-2.5 left-2.5 size-4" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search saved texts"
                  className="pl-8"
                />
              </div>
              {canAdd && (
                <Button
                  variant="brand"
                  size="icon"
                  title="New saved text"
                  aria-label="New saved text"
                  onClick={() => guard(() => open("new"))}
                >
                  <Plus />
                </Button>
              )}
            </div>
            <Segmented
              label="Channel"
              value={filter}
              onChange={setFilter}
              options={[
                { value: "all", label: "All" },
                { value: "sms", label: "SMS" },
                { value: "whatsapp", label: "WhatsApp" },
              ]}
            />
          </div>
          {templatesQ.isLoading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <p className="text-muted-foreground p-6 text-center text-sm">
              {templates.length === 0 ? "No saved texts yet" : "No saved text found"}
            </p>
          ) : (
            <ul className="max-h-[70dvh] overflow-y-auto p-2">
              {shown.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => t.id !== selected && guard(() => open(t.id, t))}
                    aria-current={t.id === selected}
                    className={cn(
                      "w-full rounded-md px-3 py-2.5 text-left transition-colors",
                      t.id === selected ? "bg-brand-fixed-dim/20" : "hover:bg-muted",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{t.name}</span>
                      <Badge variant="outline" className="shrink-0">
                        {t.channel === "" ? "Both" : t.channel_display}
                      </Badge>
                    </span>
                    <span className="text-muted-foreground block truncate text-xs">{t.text}</span>
                    <span className="text-muted-foreground mt-0.5 block text-[11px]">
                      {t.use_count > 0
                        ? `Used ${t.use_count} time${t.use_count === 1 ? "" : "s"}${t.last_used_at ? ` · last ${formatDate(t.last_used_at)}` : ""}`
                        : "Not used yet"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        {selected == null ? (
          <div className="text-muted-foreground flex min-h-80 flex-col items-center justify-center gap-3 p-8 text-center text-sm">
            <MessageSquareText className="size-8 opacity-40" />
            <p className="max-w-sm">
              Texts anyone can pick when sending an SMS or WhatsApp message. Picking one fills the message; it can still
              be changed before sending.
            </p>
            {canAdd ? (
              <Button variant="outline" onClick={() => open("new")}>
                <Plus /> New saved text
              </Button>
            ) : (
              "No saved text picked"
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="grid min-w-0 xl:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
            <div className="flex min-w-0 flex-col gap-4 p-5">
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="space-y-1.5">
                  <Label htmlFor="text-name" required>
                    Name
                  </Label>
                  <Input
                    key={String(selected)}
                    id="text-name"
                    value={draft.name}
                    onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                    maxLength={120}
                    autoFocus={isNew}
                    disabled={!editable}
                    placeholder="e.g. Fee reminder"
                    aria-invalid={!!errors.name}
                  />
                  {errors.name && <p className="text-destructive text-xs">{errors.name}</p>}
                </div>
                <div className="space-y-1.5">
                  <span className="text-sm font-medium">For</span>
                  {editable ? (
                    <Segmented
                      label="For"
                      value={draft.channel === "" ? "both" : draft.channel}
                      onChange={(v) => setDraft((d) => ({ ...d, channel: v === "both" ? "" : v }))}
                      options={CHANNEL_CHOICES}
                    />
                  ) : (
                    <p className="text-sm">{current?.channel === "" ? "SMS and WhatsApp" : current?.channel_display}</p>
                  )}
                  {errors.channel && <p className="text-destructive text-xs">{errors.channel}</p>}
                </div>
              </div>

              <MessageTextField
                id="text-body"
                label="Text"
                value={draft.text}
                onChange={(text) => setDraft((d) => ({ ...d, text }))}
                channel={draft.channel}
                maxLength={maxLength}
                variables={variables}
                error={errors.text}
                rows={8}
                disabled={!editable}
              >
                {draft.channel === "" && (
                  <p className="text-muted-foreground text-xs">
                    For both, the SMS limit ({smsMax} characters) applies.
                  </p>
                )}
              </MessageTextField>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
                {current && can("messages.templates.delete") ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setAskDelete(true)}
                  >
                    <Trash2 /> Delete
                  </Button>
                ) : (
                  <span />
                )}
                {editable && (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={!dirty || save.isPending}
                      onClick={() => (isNew ? open(null) : current && open(current.id, current))}
                    >
                      {isNew ? "Cancel" : "Undo changes"}
                    </Button>
                    <Button
                      type="submit"
                      variant="brand"
                      loading={save.isPending}
                      disabled={!dirty || !draft.name.trim() || !draft.text.trim() || hasTextProblem(problems)}
                    >
                      {isNew ? "Add saved text" : "Save"}
                    </Button>
                  </div>
                )}
              </div>
              {current && (
                <p className="text-muted-foreground text-xs">
                  {current.updated_by_name || current.created_by_name
                    ? `Last changed by ${current.updated_by_name || current.created_by_name} · `
                    : ""}
                  {formatDate(current.updated_at)}
                </p>
              )}
            </div>
            <div className="bg-muted/40 flex min-h-0 flex-col gap-2 border-t p-4 xl:border-t-0 xl:border-l">
              <span className="text-sm font-medium">Preview</span>
              <p className="text-muted-foreground text-xs">With sample values; each person gets their own.</p>
              <div className="bg-background rounded-lg border px-3 py-2 text-sm whitespace-pre-wrap">
                {draft.text.trim() ? fillSamples(draft.text, variables) : "—"}
              </div>
            </div>
          </form>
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

      <AlertDialog open={askDelete} onOpenChange={setAskDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{current?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              It is deleted for everyone. Messages already sent with it are kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              disabled={remove.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!current) return;
                remove.mutate(current.id, {
                  onSuccess: () => {
                    setAskDelete(false);
                    const next = templates.find((t) => t.id !== current.id);
                    if (next) open(next.id, next);
                    else open(null);
                  },
                });
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
