import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarClock,
  Check,
  ChevronDown,
  ChevronRight,
  Mail,
  MessageCircle,
  Phone,
  Send,
  UserRound,
  Wallet,
  X,
} from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { BulkBar, TickAllBox, TickBox } from "@/components/bulk-select";
import { MonthPicker } from "@/components/month-picker";
import { BulkMessageButtons } from "@/components/messages/message-buttons";
import { RowActions } from "@/components/row-actions";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useSendDueReminder, useSendReminders, useSetDuesOwner } from "@/hooks/use-dues";
import { useDueInMonth, useWhoOwes } from "@/hooks/use-reports";
import { useSendableChannels } from "@/hooks/use-messages";
import { useTicks } from "@/hooks/use-ticks";
import { useAgentOptions } from "@/hooks/use-users";
import { daysText } from "@/lib/due-dates";
import { formatDate, formatNPR, formatPhone, initialsOf } from "@/lib/leads-format";
import { telHref, whatsappHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { ChangeDueDatesDialog } from "@/pages/leads/components/due-dates";
import { type ComposeLead, EmailComposer } from "@/pages/leads/components/email-composer";
import { PaymentDialog } from "@/pages/leads/components/enrollment-dialogs";
import { leadsService } from "@/services/leads.service";
import type { DuesPerson, OwedGroup, SendRemindersResult, WhoOwesReport, WhoOwesRow } from "@/types/reports-api";

function money(value: string | null | undefined) {
  return formatNPR(Number(value ?? 0));
}

/** "2026-12" for next month, in the browser's time zone. */
function nextMonth() {
  const d = new Date();
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
}

function Kpi({
  label,
  value,
  loading,
  tone,
}: {
  label: string;
  value: string | number | undefined;
  loading: boolean;
  tone?: "late";
}) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader>
        <CardDescription className="text-sm text-neutral-500">
          {label}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <p
            className={cn(
              "text-2xl font-semibold tabular-nums",
              tone === "late" && "text-destructive",
            )}
          >
            {value ?? 0}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Person({ row }: { row: DuesPerson }) {
  return (
    <>
      {/* Opens the enrollment the money is on; a student moved to another workspace says so there. */}
      <Link
        to={`/leads/${row.lead}?tab=enrollment&enrollment=${row.enrollment}`}
        className="font-semibold hover:underline"
      >
        {row.name}
      </Link>
      <p className="text-muted-foreground text-xs">
        {row.student_id ? <span className="font-mono">{row.student_id}</span> : "—"}
        {row.phone ? ` · ${formatPhone(row.phone)}` : ""}
      </p>
    </>
  );
}

function Course({ row }: { row: DuesPerson }) {
  return (
    <>
      <Link to={`/enrollments/${row.enrollment}`} className="hover:underline">
        {row.course_name}
      </Link>
      <p className="text-muted-foreground text-xs">
        {row.batch_name ?? "—"}
        {row.seat_state === "paused" && (
          <Badge variant="outline" className="ml-1.5 align-middle">
            Paused
          </Badge>
        )}
      </p>
      {row.current_batch != null && row.current_batch !== row.batch && (
        <p className="text-muted-foreground text-xs">Now in {row.current_batch_name ?? "another batch"}</p>
      )}
    </>
  );
}

/** A person's initials in a small round badge, with their name. */
function OwnerName({ name }: { name: string }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="bg-brand-fixed-dim/30 text-brand-container flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold">
        {initialsOf(name)}
      </span>
      <span className="truncate">{name}</span>
    </span>
  );
}

/** Who chases a batch's dues: shown to everyone, picked by those who can change batches. */
function OwnerPicker({
  batchId,
  owner,
  ownerName,
  canChange,
}: {
  batchId: number | null;
  owner: number | null | undefined;
  ownerName: string | null | undefined;
  canChange: boolean;
}) {
  const [open, setOpen] = useState(false);
  const users = useAgentOptions(open);
  const setOwner = useSetDuesOwner();
  const label = owner != null ? <OwnerName name={ownerName ?? "—"} /> : <span className="text-muted-foreground">No owner</span>;
  if (batchId == null) return <span className="text-muted-foreground">—</span>;
  if (!canChange) return label;

  function pick(user: number | null) {
    setOpen(false);
    if (user === (owner ?? null) || batchId == null) return;
    setOwner.mutate({ batchId, user });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          className="-ml-2 h-8 max-w-48 justify-start px-2 font-normal"
          loading={setOwner.isPending}
          aria-label="Change the dues owner"
        >
          {owner != null ? label : <span className="text-muted-foreground">Set owner</span>}
          <ChevronDown className="ml-auto opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        <Command>
          <CommandInput placeholder="Search people…" />
          <CommandList>
            <CommandEmpty>{users.isLoading ? "Loading…" : "No one found."}</CommandEmpty>
            {owner != null && (
              <CommandItem value="__none__ no owner" onSelect={() => pick(null)}>
                <X /> No owner
              </CommandItem>
            )}
            {(users.data?.results ?? []).map((u) => (
              <CommandItem key={u.id} value={`${u.name} ${u.email ?? ""} #${u.id}`} onSelect={() => pick(u.id)}>
                <OwnerName name={u.name} />
                {u.id === owner && <Check className="ml-auto" />}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** What a Dues row can do besides calling; each is left out when the user can't. */
interface DueRowHandlers {
  onPay?: (row: DuesPerson) => void;
  onRemind?: (row: DuesPerson) => void;
  onDueDates?: (row: DuesPerson) => void;
}

/** Call, WhatsApp and Record payment in the row as room allows; all of them, and the lead and enrollment, in "…". */
function DueActions({ row, onPay, onRemind, onDueDates }: { row: DuesPerson } & DueRowHandlers) {
  const phone = row.phone;
  return (
    <RowActions
      menuLabel={`Actions for ${row.name}`}
      actions={[
        !!phone && { key: "call", label: "Call", icon: <Phone />, href: telHref(phone), inline: "always", iconOnly: true },
        !!phone && {
          key: "whatsapp",
          label: "WhatsApp",
          icon: <MessageCircle />,
          href: whatsappHref(phone),
          external: true,
          inline: "medium",
          iconOnly: true,
        },
        !!onPay && { key: "pay", label: "Record payment", icon: <Wallet />, onSelect: () => onPay(row), inline: "medium" },
        !!onRemind && { key: "remind", label: "Send reminder", icon: <Send />, onSelect: () => onRemind(row), inline: "menu" },
        !!onDueDates && {
          key: "due-dates",
          label: "Edit due dates",
          icon: <CalendarClock />,
          onSelect: () => onDueDates(row),
          inline: "menu",
        },
        { key: "lead", label: "Open student", icon: <UserRound />, href: `/leads/${row.lead}`, inline: "menu", separator: true },
        { key: "enrollment", label: "Open enrollment", icon: <BookOpen />, href: `/enrollments/${row.enrollment}`, inline: "menu" },
      ]}
    />
  );
}

/** Record payment from a dues row: the student's enrollment is picked already. */
function DuePayment({ row, onClose }: { row: DuesPerson | null; onClose: () => void }) {
  return (
    <PaymentDialog
      open={row != null}
      onClose={onClose}
      leadId={row?.lead}
      leadName={row?.name}
      enrollmentApiId={row?.enrollment}
      converted
    />
  );
}

/** Loads the row's enrollment, then opens Change due dates; saving refreshes the report. */
function DueDatesFromRow({ row, onClose }: { row: DuesPerson | null; onClose: () => void }) {
  const q = useQuery({
    queryKey: ["lead", "enrollment", row?.lead, row?.enrollment],
    queryFn: () => leadsService.enrollment(row!.lead, row!.enrollment),
    enabled: row != null,
  });
  if (!row || !q.data || q.data.id !== row.enrollment) return null;
  return <ChangeDueDatesDialog leadId={row.lead} enrollment={q.data} open onClose={onClose} />;
}

/** "Send payment reminder?" for one row (the single reminder endpoint). */
function RemindOne({ row, onClose }: { row: DuesPerson | null; onClose: () => void }) {
  const send = useSendDueReminder();
  return (
    <AlertDialog open={row != null} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Send payment reminder?</AlertDialogTitle>
          <AlertDialogDescription>
            {row?.name} · {row?.course_name}
            {row && "owed" in row ? ` · ${money((row as WhoOwesRow).owed)} due` : ""}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Back</AlertDialogCancel>
          <Button
            variant="brand"
            loading={send.isPending}
            onClick={() => row && send.mutate({ lead: row.lead, enrollment: row.enrollment }, { onSuccess: onClose })}
          >
            <Send /> Send
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** "Reminder sent to 2. 1 skipped: no email address" — the reason when they share one. */
function remindersText(res: SendRemindersResult) {
  const sent = `Reminder sent to ${res.sent}.`;
  const n = res.skipped.length;
  if (!n) return sent;
  const reasons = new Set(res.skipped.map((s) => s.reason));
  const why = reasons.size === 1 ? `: ${[...reasons][0].toLowerCase()}` : "";
  return `${sent} ${n} skipped${why}`;
}

/** Who a bulk reminder skipped, and why. */
function SkippedDialog({
  skipped,
  onClose,
}: {
  skipped: SendRemindersResult["skipped"] | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={skipped != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Not sent</DialogTitle>
          <DialogDescription>These students didn't get the reminder.</DialogDescription>
        </DialogHeader>
        <ul className="max-h-80 divide-y overflow-y-auto text-sm">
          {(skipped ?? []).map((s) => (
            <li key={s.enrollment} className="flex items-center justify-between gap-3 py-2">
              <Link to={`/enrollments/${s.enrollment}`} className="min-w-0 truncate font-medium hover:underline">
                {s.name}
              </Link>
              <span className="text-muted-foreground shrink-0 text-xs">{s.reason}</span>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The row dialogs every Dues table shares: payment, reminder and due dates. */
function useRowDialogs() {
  const { can } = useRole();
  const [paying, setPaying] = useState<DuesPerson | null>(null);
  const [reminding, setReminding] = useState<DuesPerson | null>(null);
  const [dating, setDating] = useState<DuesPerson | null>(null);
  const manage = can("enrollment.manage");
  const handlers: DueRowHandlers = {
    onPay: can("payment.record") ? setPaying : undefined,
    onRemind: manage ? setReminding : undefined,
    onDueDates: manage ? setDating : undefined,
  };
  const dialogs = (
    <>
      <DuePayment row={paying} onClose={() => setPaying(null)} />
      <RemindOne row={reminding} onClose={() => setReminding(null)} />
      <DueDatesFromRow row={dating} onClose={() => setDating(null)} />
    </>
  );
  return { handlers, dialogs };
}

function TableState({
  loading,
  empty,
  cols,
  error,
}: {
  loading: boolean;
  empty: boolean;
  cols: number;
  error?: string;
}) {
  if (loading) {
    return Array.from({ length: 3 }).map((_, i) => (
      <TableRow key={i}>
        <TableCell colSpan={cols} className="pl-6">
          <Skeleton className="h-5 w-full" />
        </TableCell>
      </TableRow>
    ));
  }
  if (error || empty) {
    return (
      <TableRow>
        <TableCell colSpan={cols} className="text-muted-foreground py-10 text-center">
          {error ?? "No dues."}
        </TableCell>
      </TableRow>
    );
  }
  return null;
}

/* ------------------------------------------------------------ who owes */

type OwedView = "students" | "counselor" | "batch";

/** The group a student list is narrowed to, picked from a By counselor or By batch row. */
interface OwedFilter {
  counselor?: number | "none";
  batch?: number;
  label: string;
}

interface GroupRow extends OwedGroup {
  key: string;
  name: string;
  /** Picking the row narrows the student list to it; none for "No batch". */
  filter?: OwedFilter;
  /** By batch only. */
  batch?: number | null;
  dues_owner?: number | null;
  dues_owner_name?: string | null;
}

function groupRows(data: WhoOwesReport | undefined, view: OwedView): GroupRow[] {
  if (view === "counselor") {
    return (data?.by_counselor ?? []).map((g) => {
      const name = g.counselor_name ?? "Not assigned";
      return { ...g, key: String(g.counselor), name, filter: { counselor: g.counselor ?? "none", label: name } };
    });
  }
  return (data?.by_batch ?? []).map((g) => {
    const name = g.batch == null ? "No batch" : (g.batch_name ?? "—");
    return {
      ...g,
      key: String(g.batch),
      name,
      filter: g.batch == null ? undefined : { batch: g.batch, label: name },
    };
  });
}

/** A student under an opened By batch row, in the group table's columns. */
function GroupStudentRow({ row, handlers }: { row: WhoOwesRow; handlers: DueRowHandlers }) {
  return (
    <TableRow className="bg-muted/30">
      <TableCell className="pl-14">
        <Person row={row} />
        {row.current_batch != null && row.current_batch !== row.batch && (
          <p className="text-muted-foreground text-xs">Now in {row.current_batch_name ?? "another batch"}</p>
        )}
      </TableCell>
      <TableCell className={cn("text-xs", !row.counselor_name && "text-muted-foreground")}>
        {row.counselor_name ?? "Not assigned"}
      </TableCell>
      <TableCell className="text-muted-foreground text-right text-xs">
        {row.next_due_on ? `Next ${formatDate(row.next_due_on)}` : ""}
      </TableCell>
      <TableCell className="text-right tabular-nums">{money(row.owed)}</TableCell>
      <TableCell className={cn("text-right tabular-nums", Number(row.late) > 0 && "text-destructive")}>
        {Number(row.late) > 0 ? money(row.late) : "—"}
      </TableCell>
      <TableCell>{row.days_late > 0 ? daysText(row.days_late) : "—"}</TableCell>
      <TableCell className="pr-6">
        <DueActions row={row} {...handlers} />
      </TableCell>
    </TableRow>
  );
}

/** The students of one By batch row (the report's rows on that money batch). */
function studentsOf(results: WhoOwesRow[], batch: number | null | undefined) {
  return results.filter((r) => (r.batch ?? null) === (batch ?? null));
}

function OwedGroups({
  view,
  rows,
  results,
  loading,
  error,
  onPick,
  canChangeOwner,
  handlers,
}: {
  view: OwedView;
  rows: GroupRow[];
  /** Every student row, for opening a By batch row. */
  results: WhoOwesRow[];
  loading: boolean;
  error?: string;
  onPick: (f: OwedFilter) => void;
  canChangeOwner: boolean;
  handlers: DueRowHandlers;
}) {
  const byBatch = view === "batch";
  const [open, setOpen] = useState<Set<string>>(new Set());
  const cols = byBatch ? 7 : 5;
  function toggle(key: string) {
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-6">{view === "counselor" ? "Counselor" : "Batch"}</TableHead>
          {byBatch && <TableHead>Dues owner</TableHead>}
          <TableHead className="text-right">Students</TableHead>
          <TableHead className="text-right">Due</TableHead>
          <TableHead className="text-right">Late</TableHead>
          <TableHead className={cn(!byBatch && "pr-6")}>Longest late</TableHead>
          {byBatch && <TableHead className="pr-6" />}
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableState loading={loading} empty={!rows.length} cols={cols} error={error} />
        {!loading &&
          rows.map((g) => {
            const isOpen = byBatch && open.has(g.key);
            return (
              <Fragment key={g.key}>
                <TableRow>
                  <TableCell className="pl-6">
                    <div className="flex items-center gap-1">
                      {byBatch && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="-ml-2 size-7"
                          aria-expanded={isOpen}
                          aria-label={isOpen ? `Hide ${g.name}'s students` : `Show ${g.name}'s students`}
                          onClick={() => toggle(g.key)}
                        >
                          {isOpen ? <ChevronDown /> : <ChevronRight />}
                        </Button>
                      )}
                      {g.filter ? (
                        <button
                          type="button"
                          className={cn(
                            "text-left font-semibold hover:underline",
                            g.filter.counselor === "none" && "text-amber-600",
                          )}
                          onClick={() => g.filter && onPick(g.filter)}
                        >
                          {g.name}
                        </button>
                      ) : (
                        <span className="text-muted-foreground font-semibold">{g.name}</span>
                      )}
                    </div>
                  </TableCell>
                  {byBatch && (
                    <TableCell>
                      <OwnerPicker
                        batchId={g.batch ?? null}
                        owner={g.dues_owner}
                        ownerName={g.dues_owner_name}
                        canChange={canChangeOwner}
                      />
                    </TableCell>
                  )}
                  <TableCell className="text-right tabular-nums">{g.students}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{money(g.owed)}</TableCell>
                  <TableCell
                    className={cn(
                      "text-right tabular-nums",
                      Number(g.late) > 0 && "text-destructive font-semibold",
                    )}
                  >
                    {Number(g.late) > 0 ? money(g.late) : "—"}
                  </TableCell>
                  <TableCell className={cn(!byBatch && "pr-6")}>
                    {g.days_late > 0 ? daysText(g.days_late) : "—"}
                  </TableCell>
                  {byBatch && <TableCell className="pr-6" />}
                </TableRow>
                {isOpen &&
                  studentsOf(results, g.batch).map((r) => (
                    <GroupStudentRow key={r.enrollment} row={r} handlers={handlers} />
                  ))}
              </Fragment>
            );
          })}
      </TableBody>
    </Table>
  );
}

type OwnerFilter = "all" | "mine" | "none";

function WhoOwes() {
  const { user, hasPerm } = useAuth();
  const { can } = useRole();
  const [lateOnly, setLateOnly] = useState(false);
  const [pausedOnly, setPausedOnly] = useState(false);
  const [view, setView] = useState<OwedView>("batch");
  const [filter, setFilter] = useState<OwedFilter | null>(null);
  const [owner, setOwner] = useState<OwnerFilter>("all");
  // A group view adds up everyone; the student list can be narrowed to one group.
  const narrowed = view === "students" && filter;
  const { data, isLoading } = useWhoOwes({
    late_only: lateOnly || undefined,
    seat: pausedOnly ? "paused" : undefined,
    counselor: narrowed ? filter.counselor : undefined,
    batch: narrowed ? filter.batch : undefined,
    dues_owner: owner === "none" ? "none" : owner === "mine" && user ? user.id : undefined,
  });
  const s = data?.summary;
  const rows = useMemo(() => data?.results ?? [], [data]);
  const { handlers, dialogs } = useRowDialogs();

  // Ticks for the bulk bar: they clear when the list changes.
  const canRemind = can("enrollment.manage");
  const canEmail = can("email.send");
  const canMessage = useSendableChannels().length > 0;
  const canTick = view === "students" && (canRemind || canEmail || canMessage);
  const ticks = useTicks<number>([lateOnly, pausedOnly, filter, owner, view]);
  const byEnrollment = useMemo(() => new Map(rows.map((r) => [r.enrollment, r])), [rows]);
  const [askRemind, setAskRemind] = useState(false);
  const [emailing, setEmailing] = useState(false);
  const [skipped, setSkipped] = useState<SendRemindersResult["skipped"] | null>(null);
  const sendMany = useSendReminders();

  // The ticked people for the email preview: one per lead.
  const composeLeads = useMemo<ComposeLead[]>(() => {
    const seen = new Map<number, ComposeLead>();
    for (const id of ticks.ids) {
      const r = byEnrollment.get(id);
      if (r && !seen.has(r.lead)) seen.set(r.lead, { id: r.lead, name: r.name, email: r.email });
    }
    return [...seen.values()];
  }, [ticks.ids, byEnrollment]);

  function sendReminders() {
    sendMany.mutate(ticks.ids, {
      onSuccess: (res) => {
        setAskRemind(false);
        ticks.clear();
        const show = res.skipped;
        (res.sent > 0 ? toast.success : toast.warning)(remindersText(res), {
          action: show.length ? { label: "See who", onClick: () => setSkipped(show) } : undefined,
        });
      },
    });
  }

  function pick(f: OwedFilter) {
    setFilter(f);
    setView("students");
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total due" value={s && money(s.total_owed)} loading={isLoading} />
        <Kpi label="Late" value={s && money(s.total_late)} loading={isLoading} tone="late" />
        <Kpi label="Not late" value={s && money(s.not_late)} loading={isLoading} />
        <Kpi label="Students" value={s?.students} loading={isLoading} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Late 1–30 days" value={s && money(s.days_1_30)} loading={isLoading} />
        <Kpi label="Late 31–60 days" value={s && money(s.days_31_60)} loading={isLoading} />
        <Kpi label="Late 61–90 days" value={s && money(s.days_61_90)} loading={isLoading} />
        <Kpi label="Late over 90 days" value={s && money(s.over_90)} loading={isLoading} />
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs value={view} onValueChange={(v) => setView(v as OwedView)}>
              <TabsList>
                <TabsTrigger value="students">Students</TabsTrigger>
                <TabsTrigger value="counselor">By counselor</TabsTrigger>
                <TabsTrigger value="batch">By batch</TabsTrigger>
              </TabsList>
            </Tabs>
            {narrowed && (
              <Badge variant="secondary" className="gap-1 py-1 pr-1">
                {filter.label}
                <button
                  type="button"
                  aria-label="Show everyone"
                  className="hover:bg-foreground/10 rounded-full p-0.5"
                  onClick={() => setFilter(null)}
                >
                  <X className="size-3" />
                </button>
              </Badge>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Select value={owner} onValueChange={(v) => setOwner(v as OwnerFilter)}>
              <SelectTrigger className="h-9 w-40" aria-label="Dues owner">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All batches</SelectItem>
                {user && <SelectItem value="mine">My batches</SelectItem>}
                <SelectItem value="none">No owner</SelectItem>
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <Switch id="paused-only" checked={pausedOnly} onCheckedChange={setPausedOnly} />
              <Label htmlFor="paused-only">Paused only</Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch id="late-only" checked={lateOnly} onCheckedChange={setLateOnly} />
              <Label htmlFor="late-only">Late only</Label>
            </div>
          </div>
        </div>
        {view === "students" ? (
          <Table>
            <TableHeader>
              <TableRow>
                {canTick && (
                  <TableHead className="w-10 pl-6">
                    <TickAllBox ticks={ticks} ids={rows.map((r) => r.enrollment)} label="Tick every student shown" />
                  </TableHead>
                )}
                <TableHead className={cn(!canTick && "pl-6")}>Student</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Counselor</TableHead>
                <TableHead className="text-right">Due</TableHead>
                <TableHead className="text-right">Late</TableHead>
                <TableHead>Days late</TableHead>
                <TableHead>Next due</TableHead>
                <TableHead className="pr-6" />
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableState
                loading={isLoading}
                empty={!rows.length}
                cols={canTick ? 9 : 8}
                error={data?.error}
              />
              {!isLoading &&
                rows.map((r) => (
                  <TableRow key={r.enrollment} data-state={ticks.has(r.enrollment) ? "selected" : undefined}>
                    {canTick && (
                      <TableCell className="pl-6">
                        <TickBox ticks={ticks} id={r.enrollment} label={`Tick ${r.name}`} />
                      </TableCell>
                    )}
                    <TableCell className={cn(!canTick && "pl-6")}>
                      <Person row={r} />
                    </TableCell>
                    <TableCell>
                      <Course row={r} />
                    </TableCell>
                    <TableCell className={cn(!r.counselor_name && "text-muted-foreground")}>
                      {r.counselor_name ?? "Not assigned"}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {money(r.owed)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        Number(r.late) > 0 && "text-destructive font-semibold",
                      )}
                    >
                      {Number(r.late) > 0 ? money(r.late) : "—"}
                    </TableCell>
                    <TableCell>{r.days_late > 0 ? daysText(r.days_late) : "—"}</TableCell>
                    <TableCell>
                      {r.next_due_on ? (
                        <>
                          <p>{formatDate(r.next_due_on)}</p>
                          <p className="text-muted-foreground text-xs">
                            {money(r.next_due_amount)}
                          </p>
                        </>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="pr-6">
                      <DueActions row={r} {...handlers} />
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        ) : (
          <OwedGroups
            view={view}
            rows={groupRows(data, view)}
            results={rows}
            loading={isLoading}
            error={data?.error}
            onPick={pick}
            canChangeOwner={hasPerm("course.change_coursebatch")}
            handlers={handlers}
          />
        )}
      </div>

      {canTick && (
        <BulkBar ticks={ticks}>
          {canRemind && (
            <Button size="sm" variant="outline" onClick={() => setAskRemind(true)}>
              <Send /> Send reminder
            </Button>
          )}
          {canEmail && (
            <Button size="sm" variant="outline" onClick={() => setEmailing(true)}>
              <Mail /> Email
            </Button>
          )}
          {/* The text is the user's: the amount due isn't a variable yet, so "Send reminder" stays the email. */}
          <BulkMessageButtons target="enrollments" ids={ticks.ids} onSent={ticks.clear} />
        </BulkBar>
      )}

      <AlertDialog open={askRemind} onOpenChange={(o) => !o && !sendMany.isPending && setAskRemind(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Send a payment reminder to {ticks.size} student{ticks.size === 1 ? "" : "s"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Each one gets the reminder email with what is left to pay. Anyone with nothing left or no email
              address is skipped.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={sendMany.isPending}>Back</AlertDialogCancel>
            <Button variant="brand" loading={sendMany.isPending} onClick={sendReminders}>
              <Send /> Send
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <EmailComposer
        open={emailing}
        leads={composeLeads}
        bulk={{ enrollments: ticks.ids }}
        noun="student"
        onClose={() => setEmailing(false)}
        onSent={ticks.clear}
      />
      <SkippedDialog skipped={skipped} onClose={() => setSkipped(null)} />
      {dialogs}
    </div>
  );
}

/* ------------------------------------------------------------ due in month */

function DueInMonth() {
  const [month, setMonth] = useState(nextMonth());
  const { data, isLoading } = useDueInMonth({ month: month || undefined });
  const s = data?.summary;
  const rows = data?.results ?? [];
  const { handlers, dialogs } = useRowDialogs();

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Total due" value={s && money(s.total_due)} loading={isLoading} />
        <Kpi label="Due dates" value={s?.parts} loading={isLoading} />
        <Kpi label="Students" value={s?.students} loading={isLoading} />
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex items-center justify-end gap-2 border-b p-4">
          <Label htmlFor="due-month">Month</Label>
          <MonthPicker id="due-month" className="w-48" value={month} onChange={setMonth} />
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Due date</TableHead>
              <TableHead>Student</TableHead>
              <TableHead>Course</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Paid</TableHead>
              <TableHead className="text-right">Left</TableHead>
              <TableHead className="pr-6" />
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableState
              loading={isLoading}
              empty={!rows.length}
              cols={7}
              error={data?.error}
            />
            {!isLoading &&
              rows.map((r, i) => (
                <TableRow key={`${r.enrollment}-${r.due_on}-${i}`}>
                  <TableCell className="pl-6">
                    <p>{formatDate(r.due_on)}</p>
                    {r.kind === "extra_charge" && (
                      <p className="text-muted-foreground text-xs">Extra charge</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Person row={r} />
                  </TableCell>
                  <TableCell>
                    <Course row={r} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{money(r.amount)}</TableCell>
                  <TableCell className="text-right tabular-nums">{money(r.paid)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {money(r.left)}
                  </TableCell>
                  <TableCell className="pr-6">
                    <DueActions row={r} {...handlers} />
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>
      {dialogs}
    </div>
  );
}

/* ------------------------------------------------------------ page */

export default function DuesPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Dues</h1>
        </div>
      </div>

      <Tabs defaultValue="who-owes">
        <TabsList>
          <TabsTrigger value="who-owes">All dues</TabsTrigger>
          <TabsTrigger value="due-in-month">Due by month</TabsTrigger>
        </TabsList>
        <TabsContent value="who-owes" className="mt-4">
          <WhoOwes />
        </TabsContent>
        <TabsContent value="due-in-month" className="mt-4">
          <DueInMonth />
        </TabsContent>
      </Tabs>
    </div>
  );
}
