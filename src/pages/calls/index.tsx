import {
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  LayoutList,
  Phone,
  RefreshCw,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  keepPreviousData,
  useQuery,
} from "@tanstack/react-query";
import { useCalls, useCallSummary, useExportCalls } from "@/hooks/use-calls";
import { usersService } from "@/services/users.service";
import { branchesService } from "@/services/branches.service";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import {
  formatDateTime,
  formatDuration,
} from "@/lib/leads-format";
import { useRole } from "@/context/role";
import type { Call } from "@/types/calls";

const PAGE_SIZE = 20;
const NEPAL_OFFSET_MS = 5 * 60 * 60 * 1000 + 45 * 60 * 1000; // UTC+5:45

/* ---------------------------------------------------------------- date helpers */

function nptNow(): Date {
  return new Date(Date.now() + NEPAL_OFFSET_MS);
}

function nptStartOfDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}T00:00:00+05:45`;
}

function nptEndOfDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}T23:59:59+05:45`;
}

/* ---------------------------------------------------------------- page */

export default function CallsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = useRole();
  const isStaff = can("users.manage");

  const readParam = (name: string): string => searchParams.get(name) ?? "";

  const [search, setSearch] = useState(readParam("search"));
  const [direction, setDirection] = useState(readParam("direction") || "all");
  const [createdBy, setCreatedBy] = useState(readParam("created_by") || "");
  const [branchId, setBranchId] = useState(readParam("branch_id") || "");
  const [dateRangeLabel, setDateRangeLabel] = useState(
    readParam("date_range") ? "Custom" : "Today",
  );
  const [customFrom, setCustomFrom] = useState(readParam("call_timestamp__gte")?.slice(0, 10) ?? "");
  const [customTo, setCustomTo] = useState(readParam("call_timestamp__lte")?.slice(0, 10) ?? "");
  const [ordering, setOrdering] = useState(readParam("ordering") || "-call_timestamp");
  const [page, setPage] = useState(Number(readParam("page") || "1"));
  const [openCall, setOpenCall] = useState<Call | null>(null);

  /* Debounce search so the query fires once typing pauses. */
  const debouncedSearch = useDebouncedValue(search, 300);

  /* ---- derive gte/lte from the date-range preset ---- */
  const { gte, lte } = useMemo(() => {
    const now = nptNow();
    switch (dateRangeLabel) {
      case "Today":
        return { gte: nptStartOfDay(now), lte: nptEndOfDay(now) };
      case "Last 7 days": {
        const start = new Date(Date.now() + NEPAL_OFFSET_MS - 7 * 24 * 60 * 60 * 1000);
        return { gte: nptStartOfDay(start), lte: nptEndOfDay(now) };
      }
      case "This month": {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        return { gte: nptStartOfDay(start), lte: nptEndOfDay(now) };
      }
      case "Custom": {
        const g = customFrom ? `${customFrom}T00:00:00+05:45` : undefined;
        const l = customTo ? `${customTo}T23:59:59+05:45` : undefined;
        return { gte: g, lte: l };
      }
      default:
        return { gte: nptStartOfDay(now), lte: nptEndOfDay(now) };
    }
  }, [dateRangeLabel, customFrom, customTo]);

  /* ---- build the params sent to the API ---- */
  const params = useMemo(() => {
    const p: Record<string, string | number | undefined> = {
      page,
      page_size: PAGE_SIZE,
      ordering,
    };
    if (debouncedSearch.trim()) p.search = debouncedSearch.trim();
    if (direction !== "all") p.direction = direction;
    if (createdBy) p.created_by = Number(createdBy);
    if (isStaff && branchId) p.branch_id = Number(branchId);
    if (gte) p.call_timestamp__gte = gte;
    if (lte) p.call_timestamp__lte = lte;
    return p;
  }, [debouncedSearch, direction, createdBy, isStaff, branchId, gte, lte, ordering, page]);

  const isFilterActive =
    !!debouncedSearch.trim() ||
    direction !== "all" ||
    !!createdBy ||
    (isStaff && !!branchId) ||
    dateRangeLabel !== "Today" ||
    !!customFrom ||
    !!customTo;

  /* ---- data ---- */
  const callsQ = useCalls(params);
  const summaryQ = useCallSummary(params);

  const { data: callsData, isLoading: callsLoading, isError: callsError, refetch: refetchCalls } =
    callsQ;
  const { data: summary } = summaryQ;

  const rows: Call[] = callsData?.results ?? [];
  const totalCount = callsData?.count ?? 0;

  /* ---- users (logged-by picker) and branches (staff) ---- */
  const usersQ = useQuery({
    queryKey: ["calls", "users-picker"],
    queryFn: () => usersService.list({ page: 1, page_size: 200, is_active: true }),
    placeholderData: keepPreviousData as unknown as never,
  });
  const userOptions = (usersQ.data?.results ?? []).map((u) => ({
    value: String(u.id),
    label: u.name,
  }));

  const branchesQ = useQuery({
    queryKey: ["calls", "branches-picker"],
    queryFn: () => branchesService.list({ page: 1, page_size: 100 }),
    enabled: isStaff,
    placeholderData: keepPreviousData as unknown as never,
  });
  const branchOptions = (branchesQ.data?.results ?? []).map((b) => ({
    value: String(b.id),
    label: b.name,
  }));

  /* ---- sync filters to the URL; changing a filter resets to page 1 ---- */
  useEffect(() => {
    const next = new URLSearchParams(searchParams.toString());
    if (debouncedSearch.trim()) next.set("search", debouncedSearch.trim());
    else next.delete("search");
    next.set("direction", direction);
    if (createdBy) next.set("created_by", createdBy);
    else next.delete("created_by");
    if (isStaff && branchId) next.set("branch_id", branchId);
    else next.delete("branch_id");
    next.set("date_range", dateRangeLabel);
    if (customFrom) next.set("call_timestamp__gte", customFrom);
    else next.delete("call_timestamp__gte");
    if (customTo) next.set("call_timestamp__lte", customTo);
    else next.delete("call_timestamp__lte");
    next.set("ordering", ordering);
    next.set("page", "1");
    setSearchParams(next);
  }, [
    debouncedSearch,
    direction,
    createdBy,
    isStaff,
    branchId,
    dateRangeLabel,
    customFrom,
    customTo,
    ordering,
    searchParams,
    setSearchParams,
  ]);

  /* ---- sorting: When / Duration column headers ---- */
  const sortDirection = ordering.startsWith("-") ? "desc" : "asc";
  const sortedField = ordering.replace(/^-/, "");

  const toggleSort = useCallback((field: string) => {
    setOrdering((o) => {
      if (o === field) return `-${field}`;
      if (o === `-${field}`) return field;
      return `-${field}`;
    });
  }, []);

  /* ---- pagination text ---- */
  const startRow = totalCount > 0 ? (page - 1) * PAGE_SIZE + 1 : 0;
  const endRow = Math.min(page * PAGE_SIZE, totalCount);

  /* ---- export ---- */
  const exportMut = useExportCalls();
  const handleExport = useCallback(() => {
    exportMut.mutate(params);
  }, [exportMut, params]);

  /* ---- error state ---- */
  if (callsError) {
    return (
      <div className="space-y-6">
        <div>
          <p className="text-brand font-mono text-[11px] font-bold tracking-wider uppercase">
            CRM Workspace
          </p>
          <h1 className="font-headline mt-1 text-3xl font-semibold tracking-tight">Calls</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Call log across all leads. Branch managers see their own branch's calls.
          </p>
        </div>
        <div className="bg-destructive/10 border border-destructive/20 rounded-xl p-6">
          <h2 className="text-sm font-semibold">Something went wrong loading calls.</h2>
          <Button variant="outline" onClick={() => refetchCalls()}>
            <RefreshCw className="size-4 mr-2" /> Retry
          </Button>
        </div>
      </div>
    );
  }

  const topCalls = Math.max(1, ...(summary?.by_user.map((u) => u.calls) ?? [0]));
  const topDays = Math.max(1, ...(summary?.by_day.map((d) => d.calls) ?? [0]));

  return (
    <div className="space-y-6">
      {/* ---------------- header ---------------- */}
      <div>
        <p className="text-brand font-mono text-[11px] font-bold tracking-wider uppercase">
          CRM Workspace
        </p>
        <h1 className="font-headline mt-1 text-3xl font-semibold tracking-tight">Calls</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Every call your counselors make, searchable, filterable and exportable.
        </p>
      </div>

      {/* ---------------- summary cards (US-1) ---------------- */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total calls"
          value={summary?.total_calls ?? 0}
          sub={`${summary?.inbound ?? 0} inbound · ${summary?.outbound ?? 0} outbound`}
          icon={<Phone className="size-5" />}
        />
        <StatCard
          label="Talk time"
          value={summary?.total_formatted ?? "00:00"}
          sub={`${summary?.connected_calls ?? 0} connected`}
          icon={<Clock className="size-5" />}
        />
        <StatCard
          label="Average duration"
          value={summary?.avg_seconds ? formatDuration(summary.avg_seconds) : "00:00"}
          sub={`${summary?.total_calls ?? 0} calls`}
          icon={<LayoutList className="size-5" />}
        />
        <StatCard
          label="Connect rate"
          value={summary?.total_calls ? `${(summary.connect_rate * 100).toFixed(1)}%` : "—"}
          sub={`${summary?.connected_calls ?? 0} of ${summary?.total_calls ?? 0}`}
          icon={<BarChart3 className="size-5" />}
        />
      </div>

      {/* ---------------- charts (US-1) ---------------- */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="bg-card rounded-2xl border shadow-sm p-5">
          <h3 className="text-muted-foreground font-mono text-[10px] font-bold tracking-wider uppercase mb-3">
            Calls per day
          </h3>
          <div className="h-32 flex items-end gap-1.5">
            {(summary?.by_day ?? []).map((d) => (
              <span
                key={d.date}
                className="flex-1 rounded-t bg-brand"
                style={{ height: `${Math.max(12, (d.calls / topDays) * 100)}%` }}
                title={`${d.date}: ${d.calls} calls`}
              />
            ))}
            {(summary?.by_day ?? []).length === 0 && (
              <span className="text-muted-foreground text-xs">No calls yet</span>
            )}
          </div>
        </div>
        <div className="bg-card rounded-2xl border shadow-sm p-5">
          <h3 className="text-muted-foreground font-mono text-[10px] font-bold tracking-wider uppercase mb-3">
            Top callers
          </h3>
          <div className="space-y-2">
            {(summary?.by_user ?? []).map((u) => (
              <div key={u.user_id ?? u.name} className="grid grid-cols-[1fr_auto] items-center gap-2">
                <div className="min-w-0 truncate">
                  <p className="text-sm">{u.name}</p>
                  <p className="text-muted-foreground text-[10px]">{u.calls} calls</p>
                </div>
                <div className="bg-muted h-2 w-32 overflow-hidden rounded-full">
                  <div
                    className="bg-brand h-full rounded-full"
                    style={{ width: `${(u.calls / topCalls) * 100}%` }}
                  />
                </div>
                <span className="text-muted-foreground w-10 text-right text-sm font-semibold tabular-nums">
                  {u.calls}
                </span>
              </div>
            ))}
            {(summary?.by_user ?? []).length === 0 && (
              <p className="text-muted-foreground text-xs py-4">No callers yet</p>
            )}
          </div>
        </div>
      </div>

      {/* ---------------- filters + table ---------------- */}
      <div className="bg-card overflow-hidden rounded-2xl border shadow-sm">
        {/* Filters */}
        <div className="border-b p-4 flex flex-wrap gap-3 items-start">
          <div className="relative min-w-[14rem] flex-1 lg:flex-none">
            <Search className="text-muted-foreground absolute top-3 left-3 size-4" />
            <Input
              placeholder="Search lead, phone, caller, notes"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="min-w-[14rem]">
            <Label className="text-xs mb-1 block">Direction</Label>
            <Select value={direction} onValueChange={setDirection}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All directions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All directions</SelectItem>
                <SelectItem value="outbound">Outbound</SelectItem>
                <SelectItem value="inbound">Inbound</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[16rem]">
            <Label className="text-xs mb-1 block">Logged by</Label>
            <Select value={createdBy} onValueChange={setCreatedBy}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All counselors" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">All counselors</SelectItem>
                {userOptions.map((u) => (
                  <SelectItem key={u.value} value={u.value}>
                    {u.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isStaff && (
            <div className="min-w-[14rem]">
              <Label className="text-xs mb-1 block">Branch</Label>
              <Select value={branchId} onValueChange={setBranchId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="All branches" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">All branches</SelectItem>
                  {branchOptions.map((b) => (
                    <SelectItem key={b.value} value={b.value}>
                      {b.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="min-w-[14rem]">
            <Label className="text-xs mb-1 block">Date range</Label>
            <Select value={dateRangeLabel} onValueChange={(v) => {
              setDateRangeLabel(v as "Today" | "Last 7 days" | "This month" | "Custom");
              if (v === "Today") {
                setCustomFrom("");
                setCustomTo("");
              }
            }}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={dateRangeLabel} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Today">Today</SelectItem>
                <SelectItem value="Last 7 days">Last 7 days</SelectItem>
                <SelectItem value="This month">This month</SelectItem>
                <SelectItem value="Custom">Custom</SelectItem>
              </SelectContent>
            </Select>
            {dateRangeLabel === "Custom" && (
              <div className="grid grid-cols-2 gap-2 mt-2">
                <div>
                  <Label className="text-xs mb-1 block">From</Label>
                  <Input
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs mb-1 block">To</Label>
                  <Input
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setSearch("");
                setDirection("all");
                setCreatedBy("");
                setBranchId("");
                setDateRangeLabel("Today");
                setCustomFrom("");
                setCustomTo("");
              }}
            >
              Clear filters
            </Button>
            <Button
              variant="brand"
              size="sm"
              disabled={exportMut.isPending}
              onClick={handleExport}
            >
              {exportMut.isPending ? "Preparing…" : (
                <>
                  <Download className="size-4 mr-2" /> Export CSV
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="text-xs text-muted-foreground">
                <TableHead
                  className="cursor-pointer select-none"
                  onClick={() => toggleSort("call_timestamp")}
                >
                  When{" "}
                  {sortedField === "call_timestamp" ? (
                    sortDirection === "asc" ? (
                      <ChevronUp className="size-3 ml-1" />
                    ) : (
                      <ChevronDown className="size-3 ml-1" />
                    )
                  ) : null}
                </TableHead>
                <TableHead>Direction</TableHead>
                <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("lead_name")}>
                  Lead
                </TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Logged by</TableHead>
                <TableHead
                  className="cursor-pointer select-none text-right"
                  onClick={() => toggleSort("duration_seconds")}
                >
                  Duration{" "}
                  {sortedField === "duration_seconds" ? (
                    sortDirection === "asc" ? (
                      <ChevronUp className="size-3 ml-1" />
                    ) : (
                      <ChevronDown className="size-3 ml-1" />
                    )
                  ) : null}
                </TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead className="text-right">Recording</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {callsLoading &&
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={8}>
                      <Skeleton className="h-6 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!callsLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-14 text-center">
                    {!isFilterActive ? (
                      <>
                        <Phone className="text-muted-foreground mx-auto size-10 opacity-40 mb-2" />
                        <h3 className="text-sm font-semibold">No calls yet</h3>
                        <p className="text-muted-foreground text-sm">
                          No call records have been logged.
                        </p>
                      </>
                    ) : (
                      <>
                        <Search className="text-muted-foreground mx-auto size-10 opacity-40 mb-2" />
                        <h3 className="text-sm font-semibold">
                          No calls match these filters
                        </h3>
                        <p className="text-muted-foreground text-sm">
                          Try clearing or adjusting your filters.
                        </p>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((call) => (
                <TableRow
                  key={call.id}
                  className="cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => setOpenCall(call)}
                >
                  <TableCell className="whitespace-nowrap text-muted-foreground font-mono text-xs">
                    {formatDateTime(call.call_timestamp)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={call.direction === "outbound" ? "secondary" : "default"}
                      className="capitalize"
                    >
                      {call.direction}
                    </Badge>
                  </TableCell>
                  <TableCell className="min-w-0">
                    <p className="font-semibold truncate" title={call.lead_name}>
                      <a
                        href={`/leads/${call.lead}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-brand hover:underline"
                      >
                        {call.lead_name}
                      </a>
                    </p>
                    <p className="text-muted-foreground text-[10px] font-mono">
                      {call.lead_reference_number || "—"}
                    </p>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {call.phone_number || "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {call.created_by_name || "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-sm font-medium font-mono">
                    {call.duration_formatted || "00:00"}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm truncate" style={{ maxWidth: 140 }}>
                    {call.outcome || "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {call.recording_url ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground size-7"
                        onClick={(e) => {
                          e.stopPropagation();
                          window.open(call.recording_url!, "_blank");
                        }}
                        title="Open recording"
                      >
                        <ExternalLink className="size-4" />
                      </Button>
                    ) : (
                      <span className="text-muted-foreground text-[10px]">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Pagination + count */}
        <div className="border-t p-4 flex items-center justify-between text-sm">
          <div className="text-muted-foreground">
            Showing {startRow}–{endRow} of {totalCount}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1 || callsLoading}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={endRow >= totalCount || callsLoading}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      </div>

      {/* ---------------- call detail sheet (US-3) ---------------- */}
      <Sheet open={openCall != null} onOpenChange={(o) => !o && setOpenCall(null)}>
        <SheetContent className="sm:max-w-2xl">
          <SheetHeader>
            {openCall ? (
              <>
                <SheetTitle className="flex items-center gap-2">
                  {openCall.lead_name}
                  <Badge variant="secondary" className="capitalize">
                    {openCall.direction}
                  </Badge>
                </SheetTitle>
                <SheetDescription>
                  {formatDateTime(openCall.call_timestamp)} ·{" "}
                  {openCall.created_by_name || "—"}
                </SheetDescription>
              </>
            ) : null}
          </SheetHeader>
          <SheetBody>
            {openCall ? (
              <div className="space-y-3">
                <FieldRow label="Lead" value={openCall.lead_name} />
                <FieldRow label="Reference" value={openCall.lead_reference_number || "—"} />
                <FieldRow label="Phone" value={openCall.phone_number || "—"} />
                <FieldRow label="Direction" value={openCall.direction} />
                <FieldRow label="Caller" value={openCall.caller || "—"} />
                <FieldRow label="Logged by" value={openCall.created_by_name || "—"} />
                <FieldRow label="Duration" value={openCall.duration_formatted || "00:00"} />
                <FieldRow label="Outcome" value={openCall.outcome || "—"} />
                <FieldRow label="Notes" value={openCall.notes || "—"} />
                <FieldRow label="Next action" value={openCall.next_action || "—"} />
                <FieldRow
                  label="Next follow-up"
                  value={openCall.next_followup_at ? formatDateTime(openCall.next_followup_at) : "—"}
                />
                {openCall.recording_url && (
                  <div>
                    <Label className="text-xs">Recording</Label>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => window.open(openCall.recording_url!, "_blank")}
                    >
                      <ExternalLink className="size-4 mr-1" /> Open recording
                    </Button>
                  </div>
                )}
              </div>
            ) : null}
          </SheetBody>
          <SheetFooter>
            <Button variant="outline" onClick={() => setOpenCall(null)}>
              Close
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/* ---------------------------------------------------------------- bits */

function StatCard({
  label,
  value,
  sub,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  sub: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="bg-card rounded-2xl border shadow-sm p-5">
      <div className="flex items-center gap-3">
        <div className="bg-surface-container-low rounded-xl p-2.5 text-muted-foreground">
          {icon}
        </div>
        <div>
          <p className="text-muted-foreground font-mono text-[10px] font-bold tracking-wider uppercase">
            {label}
          </p>
          <p className="font-headline mt-1 text-2xl font-semibold tabular-nums">
            {value}
          </p>
          <p className="text-muted-foreground text-xs">{sub}</p>
        </div>
      </div>
    </div>
  );
}

function FieldRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[1fr_2fr] gap-2 text-sm">
      <p className="text-muted-foreground text-xs font-medium">{label}</p>
      <p className="text-muted-foreground">{value}</p>
    </div>
  );
}
