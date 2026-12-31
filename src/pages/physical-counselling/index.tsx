import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { BulkEmailButton } from "@/components/bulk-email-button";
import { BulkBar, TickAllBox, TickBox } from "@/components/bulk-select";
import { DateRange } from "@/components/date-range";
import { BulkMessageButtons } from "@/components/messages/message-buttons";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useRole } from "@/context/role";
import { useCourses } from "@/hooks/use-courses";
import { useLeadActions } from "@/hooks/use-lead-actions";
import { useLeadStatuses } from "@/hooks/use-lead-config";
import { useSendableChannels } from "@/hooks/use-messages";
import { usePhysicalCounselling } from "@/hooks/use-physical-counselling";
import { useTicks } from "@/hooks/use-ticks";
import { apiErrorMessage } from "@/lib/api";
import { fetchUpTo } from "@/lib/fetch-up-to";
import { physicalCounsellingService } from "@/services/physical-counselling.service";
import { useCounselors, useUsers } from "@/hooks/use-users";
import { formatDateTime, formatPhone } from "@/lib/leads-format";
import { StatusBadge } from "@/pages/leads/components/lead-badges";
import type { PhysicalCounsellingParams, PhysicalCounsellingRow } from "@/types/physical-counselling";

const PAGE_SIZE = 20;
const COLS = 7;
const ALL = "all";

function CounsellingRow({
  row,
  onOpen,
  tick,
}: {
  row: PhysicalCounsellingRow;
  onOpen: () => void;
  /** The row's checkbox, when the bulk bar is offered. */
  tick?: React.ReactNode;
}) {
  return (
    <TableRow className="cursor-pointer" onClick={onOpen}>
      {tick && (
        <TableCell className="w-10 pl-6" onClick={(e) => e.stopPropagation()}>
          {tick}
        </TableCell>
      )}
      <TableCell className={tick ? undefined : "pl-6"}>
        <Link
          to={`/leads/${row.lead}`}
          className="font-semibold hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {row.lead_name || "—"}
        </Link>
        {row.phone && <p className="text-muted-foreground text-xs">{formatPhone(row.phone)}</p>}
      </TableCell>
      <TableCell className="max-w-[12rem]">
        <span className="line-clamp-2">{row.course_name ?? "—"}</span>
      </TableCell>
      <TableCell className="whitespace-nowrap">{row.counselor_name ?? "—"}</TableCell>
      <TableCell className="text-muted-foreground max-w-[20rem]">
        {row.last_remarks ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="line-clamp-2 cursor-default">{row.last_remarks}</span>
            </TooltipTrigger>
            <TooltipContent side="top" align="start" className="max-w-sm text-left whitespace-pre-wrap">
              {row.last_remarks}
            </TooltipContent>
          </Tooltip>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {row.last_session_at ? formatDateTime(row.last_session_at) : "—"}
        {row.last_counselled_by_name && (
          <p className="text-muted-foreground text-xs">by {row.last_counselled_by_name}</p>
        )}
      </TableCell>
      <TableCell>
        <div className="flex flex-col items-start gap-1">
          {row.status_name ? <StatusBadge name={row.status_name} color={row.status_color ?? undefined} /> : "—"}
          {row.action_name && <span className="text-muted-foreground text-xs">{row.action_name}</span>}
        </div>
      </TableCell>
      <TableCell className="pr-6 text-right tabular-nums">{row.sessions_count}</TableCell>
    </TableRow>
  );
}

function Pager({
  page,
  count,
  shown,
  onPage,
}: {
  page: number;
  count: number;
  shown: number;
  onPage: (next: number) => void;
}) {
  if (count <= PAGE_SIZE) return null;
  const totalPages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  return (
    <div className="bg-muted/50 flex items-center justify-between border-t px-6 py-3">
      <span className="text-muted-foreground text-sm">
        Showing {shown} of {count} leads
      </span>
      <div className="flex items-center gap-2">
        <Button
          aria-keyshortcuts="["
          aria-label="Previous page"
          variant="ghost"
          size="icon"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft />
        </Button>
        <span className="text-muted-foreground text-sm">
          {page} / {totalPages}
        </span>
        <Button
          aria-keyshortcuts="]"
          aria-label="Next page"
          variant="ghost"
          size="icon"
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

/** A Select of id → name with an "all" choice. */
function FilterSelect({
  value,
  onChange,
  all,
  options,
  className = "w-44",
}: {
  value: string;
  onChange: (v: string) => void;
  all: string;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className={className} aria-label={all}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{all}</SelectItem>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Physical counselling: every lead with a session at the office, newest
 * session first. The list is the log of sessions, so a lead stays here after
 * its next step and after Visited office is turned off.
 */
export default function PhysicalCounsellingPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [counselledBy, setCounselledBy] = useState(ALL);
  const [counselor, setCounselor] = useState(ALL);
  const [course, setCourse] = useState("");
  const [courseSearch, setCourseSearch] = useState("");
  const [status, setStatus] = useState(ALL);
  const [action, setAction] = useState(ALL);
  const [ordering, setOrdering] = useState<NonNullable<PhysicalCounsellingParams["ordering"]>>("-last_session_at");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const usersQ = useUsers(1, 100, "", true);
  const counselorsQ = useCounselors();
  const coursesQ = useCourses(1, 50, courseSearch);
  const statusesQ = useLeadStatuses();
  const actionsQ = useLeadActions();

  const userOptions = (usersQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name }));
  const counselorOptions = (counselorsQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name }));
  const courseOptions = (coursesQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name }));
  const statusOptions = (statusesQ.data?.results ?? []).map((s) => ({ value: String(s.id), label: s.name }));
  const actionOptions = (actionsQ.data ?? []).map((a) => ({ value: String(a.id), label: a.name }));

  const filters: PhysicalCounsellingParams = useMemo(
    () => ({
      search: debounced || undefined,
      from_date: from || undefined,
      to_date: to || undefined,
      counselled_by: counselledBy === ALL ? undefined : Number(counselledBy),
      assigned_counselor: counselor === ALL ? undefined : Number(counselor),
      primary_course: course ? Number(course) : undefined,
      status: status === ALL ? undefined : Number(status),
      action: action === ALL ? undefined : Number(action),
      ordering,
    }),
    [debounced, from, to, counselledBy, counselor, course, status, action, ordering],
  );

  // Any filter change goes back to the first page.
  useEffect(() => setPage(1), [filters]);

  const list = usePhysicalCounselling({ ...filters, page, page_size: PAGE_SIZE });
  const rows = useMemo(() => list.data?.results ?? [], [list.data]);
  const count = list.data?.count ?? 0;
  // Ticked leads, for one email or message each; they clear with the filters or page.
  const canEmail = useRole().can("email.send");
  const canMessage = useSendableChannels().length > 0;
  const canTick = canEmail || canMessage;
  const cols = COLS + (canTick ? 1 : 0);
  const ticks = useTicks<number>({ filters, page });
  const [fetched, setFetched] = useState<PhysicalCounsellingRow[]>([]);
  const [selectingAll, setSelectingAll] = useState(false);
  const people = useMemo(() => {
    const byLead = new Map([...fetched, ...rows].map((r) => [r.lead, r]));
    return ticks.ids.flatMap((id) => {
      const r = byLead.get(id);
      return r ? [{ id: r.lead, name: r.lead_name }] : [];
    });
  }, [fetched, rows, ticks.ids]);

  async function selectAll() {
    setSelectingAll(true);
    try {
      const all = await fetchUpTo((p, size) => physicalCounsellingService.list({ ...filters, page: p, page_size: size }));
      setFetched(all);
      ticks.setMany(
        all.map((r) => r.lead),
        true,
      );
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not tick every lead"));
    } finally {
      setSelectingAll(false);
    }
  }

  const filtered =
    !!debounced || !!from || !!to || !!course || [counselledBy, counselor, status, action].some((v) => v !== ALL);

  function clearFilters() {
    setSearch("");
    setFrom("");
    setTo("");
    setCounselledBy(ALL);
    setCounselor(ALL);
    setCourse("");
    setStatus(ALL);
    setAction(ALL);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Physical counselling</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Leads counselled at the office, newest session first. Turn on Visited office on a lead to add one.
        </p>
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <div className="flex flex-wrap items-center gap-2 border-b p-4">
          <div className="relative min-w-[14rem] flex-1">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search name, phone or email…"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <DateRange from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
          <div className="w-48">
            <Combobox
              value={course}
              onChange={setCourse}
              options={courseOptions}
              placeholder="All courses"
              searchPlaceholder="Search courses…"
              emptyText="No courses found."
              onSearchChange={setCourseSearch}
              loading={coursesQ.isFetching}
            />
          </div>
          <FilterSelect value={counselor} onChange={setCounselor} all="All counselors" options={counselorOptions} />
          <FilterSelect value={counselledBy} onChange={setCounselledBy} all="Counselled by anyone" options={userOptions} />
          <FilterSelect value={status} onChange={setStatus} all="All statuses" options={statusOptions} />
          <FilterSelect value={action} onChange={setAction} all="All actions" options={actionOptions} className="w-40" />
          <Select value={ordering} onValueChange={(v) => setOrdering(v as typeof ordering)}>
            <SelectTrigger className="w-44" aria-label="Sort">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="-last_session_at">Newest session</SelectItem>
              <SelectItem value="last_session_at">Oldest session</SelectItem>
              <SelectItem value="-sessions_count">Most sessions</SelectItem>
            </SelectContent>
          </Select>
          {filtered && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear
            </Button>
          )}
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {canTick && (
                  <TableHead className="w-10 pl-6">
                    <TickAllBox ticks={ticks} ids={rows.map((r) => r.lead)} label="Tick all on this page" />
                  </TableHead>
                )}
                <TableHead className={canTick ? undefined : "pl-6"}>Lead</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Counselor</TableHead>
                <TableHead>Last remarks</TableHead>
                <TableHead>Visited on</TableHead>
                <TableHead>Status / Action</TableHead>
                <TableHead className="pr-6 text-right">Sessions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.isLoading &&
                Array.from({ length: 3 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell colSpan={cols} className="pl-6">
                      <Skeleton className="h-5 w-full" />
                    </TableCell>
                  </TableRow>
                ))}
              {!list.isLoading && rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={cols} className="text-muted-foreground py-10 text-center">
                    {filtered ? "No sessions match these filters." : "No physical counselling sessions yet."}
                  </TableCell>
                </TableRow>
              )}
              {rows.map((r) => (
                <CounsellingRow
                  key={r.lead}
                  row={r}
                  onOpen={() => navigate(`/leads/${r.lead}`)}
                  tick={
                    canTick ? (
                      <TickBox ticks={ticks} id={r.lead} label={`Tick ${r.lead_name || "lead"}`} />
                    ) : undefined
                  }
                />
              ))}
            </TableBody>
          </Table>
        </div>
        <Pager page={page} count={count} shown={rows.length} onPage={setPage} />
      </div>
      {canTick && (
        <BulkBar
          ticks={ticks}
          selectAll={
            count > rows.length
              ? {
                  label: `Select all ${Math.min(count, ticks.limit)} matching`,
                  onSelect: () => void selectAll(),
                  loading: selectingAll,
                }
              : undefined
          }
        >
          <BulkEmailButton target="leads" ids={ticks.ids} people={people} noun="lead" onSent={ticks.clear} />
          <BulkMessageButtons target="leads" ids={ticks.ids} noun="lead" onSent={ticks.clear} />
        </BulkBar>
      )}
    </div>
  );
}
