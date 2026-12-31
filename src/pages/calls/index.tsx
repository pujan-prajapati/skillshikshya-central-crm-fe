import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  LoaderCircle,
  Plus,
  Search,
} from "lucide-react";
import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { DailyBarChart as MiniBars, MeterList as HBarList } from "@/components/charts";
import { DateRange } from "@/components/date-range";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useCalls, useCallBranches, useCallSummary } from "@/hooks/use-calls";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useUsers } from "@/hooks/use-users";
import { apiErrorMessage } from "@/lib/api";
import { formatDuration, formatPhone, NEPAL_OFFSET, nepalToday } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { callsService } from "@/services/calls.service";
import type { ApiCall, CallsFilters, CallsSummary } from "@/types/calls-api";
import { CallDetails, CallLeadLink, RecordingLink } from "./call-details";
import { directionLabel, formatCallDate } from "./call-format";

const PAGE_SIZE = 20;
const COLS = 8;

const percent = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });

function Kpi({
  label,
  value,
  sub,
  loading,
}: {
  label: string;
  value: string | number | undefined;
  sub?: string;
  loading: boolean;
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
          <>
            <p className="text-2xl font-semibold tabular-nums">{value ?? 0}</p>
            {sub && <p className="text-muted-foreground mt-1 text-xs">{sub}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function CallSummary({ data, loading }: { data?: CallsSummary; loading: boolean }) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Total calls" value={data?.total_calls} loading={loading}
          sub={data && `${data.inbound} inbound · ${data.outbound} outbound`} />
        <Kpi label="Talk time" value={data?.total_formatted ?? "00:00:00"} loading={loading} />
        <Kpi label="Average duration" value={data?.avg_seconds ? formatDuration(data.avg_seconds) : "0 sec"} loading={loading} />
        <Kpi label="Connect rate" value={percent.format(data?.connect_rate ?? 0)} loading={loading}
          sub={data && `${data.connected_calls} connected`} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="min-w-0 gap-3">
          <CardHeader><h2 className="font-semibold">Calls per day (Nepal time)</h2></CardHeader>
          <CardContent className="overflow-x-auto">
            {loading ? <Skeleton className="h-44 w-full" /> : (
              <MiniBars data={(data?.by_day ?? []).map(({ date, calls }) => ({ date, value: calls }))}
                unit={["call", "calls"]} emptyText="No calls to chart." />
            )}
          </CardContent>
        </Card>
        <Card className="min-w-0 gap-3">
          <CardHeader><h2 className="font-semibold">Top 10 callers</h2></CardHeader>
          <CardContent>
            {loading ? <Skeleton className="h-44 w-full" /> : data && data.by_user.length > 0 ? (
              <div className="space-y-3.5">
                {data.by_user.map(({ user_id, name, calls }) => (
                  <HBarList key={user_id ?? "unknown"} rows={[
                    { label: name, value: calls, share: Math.round((calls / data.total_calls) * 100) },
                  ]} />
                ))}
              </div>
            ) : <p className="text-muted-foreground text-sm">No callers to rank.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

const SORT_OPTIONS = ["-call_timestamp", "call_timestamp", "-duration_seconds", "duration_seconds"] as const;
type Sort = typeof SORT_OPTIONS[number];
type SortColumn = "call_timestamp" | "duration_seconds";

function positiveInt(value: string | null) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

function dateParam(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().startsWith(value) ? value : "";
}

function presetDates(preset: string) {
  const today = nepalToday();
  if (preset === "today") return { from: today, to: today };
  if (preset === "month") {
    const first = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0));
    return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
  }
  if (preset === "week") {
    const from = new Date(`${today}T00:00:00Z`);
    from.setUTCDate(from.getUTCDate() - 6);
    return { from: from.toISOString().slice(0, 10), to: today };
  }
  return { from: "", to: "" };
}

function SortHeader({ label, column, sort, onSort }: {
  label: string; column: SortColumn; sort: Sort; onSort: (sort: Sort) => void;
}) {
  const active = sort === column || sort === `-${column}`;
  const descending = sort.startsWith("-");
  const Arrow = active ? (descending ? ArrowDown : ArrowUp) : ArrowUpDown;
  return (
    <TableHead aria-sort={active ? (descending ? "descending" : "ascending") : undefined}>
      <Button type="button" variant="ghost" size="sm" className="-ml-2"
        onClick={() => onSort(active ? (descending ? column : `-${column}`) : column)}>
        {label} <Arrow className="size-3.5" aria-hidden />
      </Button>
    </TableHead>
  );
}

function CallRow({ call, onOpen }: { call: ApiCall; onOpen: (call: ApiCall, trigger: HTMLElement) => void }) {
  return (
    <TableRow className="cursor-pointer" onClick={(event) => onOpen(call, event.currentTarget.querySelector("button") ?? event.currentTarget)}>
      <TableCell>
        <button type="button" className="whitespace-nowrap text-left hover:underline focus-visible:underline"
          aria-label={`View call details, ${formatCallDate(call.call_timestamp)}`}
          onClick={(event) => { event.stopPropagation(); onOpen(call, event.currentTarget); }}>
          {formatCallDate(call.call_timestamp)}
        </button>
      </TableCell>
      <TableCell>{directionLabel[call.direction]}</TableCell>
      <TableCell>
        <CallLeadLink call={call} />
        <div className="text-muted-foreground text-xs">{call.lead_reference_number}</div>
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.phone_number ? formatPhone(call.phone_number) : "—"}</TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name || "—"}</TableCell>
      <TableCell className="tabular-nums">{call.duration_formatted}</TableCell>
      <TableCell>{call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}</TableCell>
      <TableCell>{call.recording_url || call.recording ? <RecordingLink call={call} /> : "—"}</TableCell>
    </TableRow>
  );
}

function Pager({ page, count, shown, pending, onPage }: {
  page: number; count: number; shown: number; pending: boolean; onPage: (next: number) => void;
}) {
  if (!count) return null;
  const start = (page - 1) * PAGE_SIZE;
  return (
    <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 border-t px-4 py-3 text-sm">
      <span>{pending ? "Loading calls…" : `Showing ${start + 1}–${start + shown} of ${count}`}</span>
      <div className="flex gap-1">
        <Button aria-label="Previous page" variant="outline" size="icon" disabled={pending || page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft />
        </Button>
        <Button aria-label="Next page" variant="outline" size="icon" disabled={pending || page * PAGE_SIZE >= count} onClick={() => onPage(page + 1)}>
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

export default function CallsPage() {
  const { user } = useAuth();
  const { can } = useRole();
  const staff = Boolean(user?.is_staff);
  const [params, setParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<ApiCall | null>(null);
  const detailTrigger = useRef<HTMLElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [userSearch, setUserSearch] = useState("");

  const search = params.get("search") ?? "";
  const debounced = useDebouncedValue(search.trim(), 300);
  const searchPending = debounced !== search.trim();
  const directionValue = params.get("direction");
  const direction = directionValue === "inbound" || directionValue === "outbound" || directionValue === "whatsapp"
    ? directionValue : undefined;
  const by = positiveInt(params.get("created_by"));
  const branch = staff ? positiveInt(params.get("branch_id")) : undefined;
  const outcome = params.get("outcome") || undefined;
  const from = dateParam(params.get("from"));
  const to = dateParam(params.get("to"));
  const periodValue = params.get("period");
  const period = periodValue && ["today", "week", "month", "custom"].includes(periodValue)
    ? periodValue : from || to ? "custom" : "all";
  const sort = SORT_OPTIONS.find((option) => option === params.get("ordering")) ?? "-call_timestamp";
  const page = positiveInt(params.get("page")) ?? 1;

  const filters: CallsFilters = {
    search: debounced || undefined,
    direction,
    outcome,
    created_by: by,
    branch_id: branch,
    call_timestamp__gte: from ? `${from}T00:00:00${NEPAL_OFFSET}` : undefined,
    call_timestamp__lte: to ? `${to}T23:59:59.999999${NEPAL_OFFSET}` : undefined,
  };
  const ordering = `${sort},-id`;
  const list = useCalls({ ...filters, ordering, page, page_size: PAGE_SIZE }, !searchPending);
  const summary = useCallSummary(filters, !searchPending);
  const users = useUsers(1, 100, userSearch, true);
  const statuses = useLeadStatuses();
  const branches = useCallBranches(staff);
  const rows = list.data?.results ?? [];
  const count = list.data?.count ?? 0;
  const pending = searchPending || list.isLoading || list.isPlaceholderData;
  const filtered = Boolean(search.trim() || direction || by || branch || from || to || outcome);
  const userOptions = [{ value: "all", label: "Everyone" }, ...(users.data?.results ?? []).map((item) => ({
    value: String(item.id), label: item.name,
  }))];
  if (by && !userOptions.some((item) => item.value === String(by))) {
    userOptions.push({ value: String(by), label: rows.find((call) => call.created_by === by)?.created_by_name || `User #${by}` });
  }

  function update(
    values: Record<string, string>,
    { keepPage = false, replace = false } = {},
  ) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (!keepPage) next.delete("page");
      for (const [key, value] of Object.entries(values)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace, preventScrollReset: true });
  }

  async function download() {
    setExporting(true);
    try {
      await callsService.exportCsv({ ...filters, ordering });
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not export calls."));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
          <p className="text-muted-foreground mt-1 leading-5">Call activity across leads.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void download()} disabled={exporting || searchPending}>
            {exporting ? <LoaderCircle className="animate-spin" /> : <Download />} Export CSV
          </Button>
          {can("leads.log_activity") && (
            <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}><Plus /> Add call</Button>
          )}
        </div>
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />
      <CallDetails call={selected} onClose={() => setSelected(null)}
        restoreFocus={() => detailTrigger.current?.focus({ preventScroll: true })} />

      {summary.isError && !searchPending ? (
        <p role="alert" className="text-muted-foreground text-sm">Could not load the call summary.</p>
      ) : <CallSummary data={summary.data} loading={summary.isLoading || searchPending} />}

      <div className="bg-card min-w-0 overflow-hidden rounded-lg border">
        <div className="grid grid-cols-1 gap-2 border-b p-4 sm:flex sm:flex-wrap sm:items-center">
          <div className="relative min-w-0 sm:min-w-52 sm:flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              className="pl-9"
              aria-label="Search calls"
              placeholder="Search lead, phone, caller or notes"
              value={search}
              onChange={(event) => update({ search: event.target.value }, { replace: true })}
            />
          </div>
          <Select value={direction ?? "all"} onValueChange={(value) => update({ direction: value === "all" ? "" : value })}>
            <SelectTrigger aria-label="Direction" className="w-full sm:w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All directions</SelectItem>
              {Object.entries(directionLabel).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={outcome ?? "all"} onValueChange={(value) => update({ outcome: value === "all" ? "" : value })}>
            <SelectTrigger aria-label="Outcome" className="w-full sm:w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All outcomes</SelectItem>
              {(statuses.data?.results ?? []).map((status) => <SelectItem key={status.id} value={status.name}>{status.name}</SelectItem>)}
              {outcome && !statuses.data?.results.some((status) => status.name === outcome) && <SelectItem value={outcome}>{outcome}</SelectItem>}
            </SelectContent>
          </Select>
          <div role="group" aria-label="Logged by" className="min-w-0 sm:w-44">
            <Combobox value={String(by ?? "all")} options={userOptions}
              loading={users.isFetching} placeholder="Logged by" searchPlaceholder="Search users…"
              onSearchChange={setUserSearch} onChange={(value) => update({ created_by: value === "all" ? "" : value })} />
          </div>
          {staff && (
            <Select value={String(branch ?? "all")} onValueChange={(value) => update({ branch_id: value === "all" ? "" : value })}>
              <SelectTrigger aria-label="Branch" className="w-full sm:w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All branches</SelectItem>
                {branches.data?.map((item) => <SelectItem key={item.id} value={String(item.id)}>{item.name}</SelectItem>)}
                {branch && !branches.data?.some((item) => item.id === branch) && <SelectItem value={String(branch)}>Branch #{branch}</SelectItem>}
              </SelectContent>
            </Select>
          )}
          <Select value={period} onValueChange={(value) => update(value === "custom" ? { period: "custom" }
            : { period: value === "all" ? "" : value, ...presetDates(value) })}>
            <SelectTrigger aria-label="Date range" className="w-full sm:w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All dates</SelectItem>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="week">Last 7 days</SelectItem>
              <SelectItem value="month">This month</SelectItem>
              <SelectItem value="custom">Custom</SelectItem>
            </SelectContent>
          </Select>
          {period === "custom" && (
            <DateRange from={from} to={to} className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] [&_input]:min-w-0 [&_input]:w-full sm:w-80"
              onFromChange={(value) => update({ from: value })} onToChange={(value) => update({ to: value })} />
          )}
          <Button type="button" variant="ghost" onClick={() => setParams(new URLSearchParams(), { preventScrollReset: true })}>
            Clear filters
          </Button>
        </div>

        <Table className="min-w-max">
          <TableHeader>
            <TableRow>
              <SortHeader label="When" column="call_timestamp" sort={sort} onSort={(value) => update({ ordering: value })} />
              <TableHead>Direction</TableHead>
              <TableHead>Lead</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Logged by</TableHead>
              <SortHeader label="Duration" column="duration_seconds" sort={sort} onSort={(value) => update({ ordering: value })} />
              <TableHead>Outcome</TableHead>
              <TableHead>Recording</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pending ? Array.from({ length: 3 }, (_, i) => (
              <TableRow key={i}><TableCell colSpan={COLS}><Skeleton className="h-5 w-full" /></TableCell></TableRow>
            )) : list.isError ? (
              <TableRow><TableCell colSpan={COLS} className="py-8 text-center">
                <p role="alert">Could not load calls.</p>
                <Button variant="outline" className="mt-2" onClick={() => void list.refetch()}>Retry</Button>
              </TableCell></TableRow>
            ) : rows.length ? rows.map((call) => (
              <CallRow key={call.id} call={call} onOpen={(row, trigger) => { detailTrigger.current = trigger; setSelected(row); }} />
            )) : (
              <TableRow><TableCell colSpan={COLS} className="text-muted-foreground py-10 text-center">
                {filtered ? "No calls match these filters." : "No calls yet."}
              </TableCell></TableRow>
            )}
          </TableBody>
        </Table>
        <Pager
          page={page}
          count={count}
          shown={rows.length}
          pending={pending}
          onPage={(next) => update({ page: next === 1 ? "" : String(next) }, { keepPage: true })}
        />
      </div>
    </div>
  );
}
