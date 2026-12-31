import { Ban, CalendarClock, Check, Eye, Hand, MessageCircle, Phone, Plus, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Chip } from "@/components/chips";
import { CopyText } from "@/components/copy-text";
import { OriginBadge } from "@/components/origin-badge";
import { RowActions } from "@/components/row-actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ListPager } from "@/components/list-pager";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type FollowUpRow, useFollowUps, useIsMine, useTakeOverFollowup } from "@/hooks/use-followups";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useCourses } from "@/hooks/use-courses";
import { FilterDate, FilterSelect } from "@/pages/leads/components/lead-filters";
import { KEY_ORIGINS, ORIGINS } from "@/lib/lead-origin";
import { formatDate, formatDue, formatPhone, relativeToToday, splitFollowUp } from "@/lib/leads-format";
import { cancelledLine } from "@/lib/followup-cancelled";
import { telHref, whatsappHref } from "@/lib/phone";
import { cn } from "@/lib/utils";
import type { ApiLeadOrigin } from "@/types/leads-api";
import { CancelFollowUpDialog } from "./cancel-follow-up-dialog";
import { type CompleteTarget, CompleteFollowUpDialog } from "./complete-follow-up-dialog";
import { type FollowUpTarget, FollowUpPanel } from "./follow-up-panel";
import { MissedBadge } from "./missed-badge";
import { ScheduleFollowUpDialog } from "./schedule-follow-up-dialog";

/** The row's remarks: two lines (full text on hover), then who and when. Hidden on narrow pages. */
function RemarksBlock({ remarks }: { remarks: NonNullable<FollowUpRow["remarks"]> }) {
  const meta =
    remarks.source === "lead"
      ? "Lead notes"
      : [remarks.by, remarks.at ? formatDate(remarks.at) : ""].filter(Boolean).join(" · ");
  return (
    <div className="hidden max-w-sm min-w-0 flex-1 @3xl/main:block">
      <Tooltip>
        <TooltipTrigger asChild>
          <p className="line-clamp-2 cursor-default text-xs break-words whitespace-pre-line">{remarks.text}</p>
        </TooltipTrigger>
        <TooltipContent side="top" align="start" className="max-w-sm text-left whitespace-pre-line">
          {remarks.text}
        </TooltipContent>
      </Tooltip>
      {meta && <p className="text-muted-foreground mt-0.5 truncate text-[11px]">{meta}</p>}
    </div>
  );
}

const BUCKETS = [
  { key: "overdue", label: "Overdue", tone: "text-destructive" },
  { key: "today", label: "Due today", tone: "text-amber-600" },
  { key: "upcoming", label: "Upcoming", tone: "text-brand" },
] as const;

type View = "all" | "overdue" | "today" | "tomorrow" | "upcoming" | "missed" | "cancelled";

function FollowUpItem({
  row,
  canComplete,
  mine,
  active,
  onOpen,
  onComplete,
  onCancel,
}: {
  row: FollowUpRow;
  canComplete: boolean;
  /** Only the person it is assigned to completes it; others take it over first. */
  mine: boolean;
  active: boolean;
  onOpen: () => void;
  onComplete: () => void;
  onCancel: () => void;
}) {
  const takeOver = useTakeOverFollowup();
  const cancelled = row.cancelled != null;
  const overdue = row.bucket === "overdue" && !cancelled;
  const canAct = canComplete && !cancelled && row.leadApiId != null && row.followupId != null;
  const key = row.origin && KEY_ORIGINS.includes(row.origin);
  return (
    <div
      className={cn(
        "hover:bg-accent/50 relative flex items-center gap-3 px-4 py-3 transition-colors",
        active && "bg-brand-fixed-dim/10",
      )}
    >
      {key && row.origin && (
        <span className={cn("absolute inset-y-0 left-0 w-1", ORIGINS[row.origin].accent)} aria-hidden />
      )}
      {/* The whole area opens the follow-up; the username's copy button sits above it. */}
      <div className="relative min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${row.leadName}`}
          className="absolute inset-0 cursor-pointer"
        />
        <p className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-semibold", cancelled && "opacity-70")}>
          {row.name && <span className={cn("min-w-0 truncate", cancelled && "line-through decoration-1")}>{row.name}</span>}
          <OriginBadge origin={row.origin} sourceName={row.sourceName} />
          {row.payment && <Badge variant="warning">Payment</Badge>}
          <MissedBadge count={row.missedCount} since={row.missedSince} />
        </p>
        <div className="text-muted-foreground flex min-w-0 items-center gap-1 text-xs">
          <span className="truncate">{[row.purpose ?? "Follow-up", row.courseName].filter(Boolean).join(" · ")}</span>
          {row.phone && (
            <>
              <span>·</span>
              <CopyText
                text={row.phone}
                display={formatPhone(row.phone)}
                label="Phone"
                className="relative shrink-0"
              />
            </>
          )}
          {row.username && (
            <>
              <span>·</span>
              <CopyText text={row.username} label="Username" className="relative" />
            </>
          )}
        </div>
        {row.cancelled && (
          <p className="text-muted-foreground truncate text-xs">
            {cancelledLine({
              cancelled_by_name: row.cancelled.byName,
              cancelled_at: row.cancelled.at,
              cancel_reason: row.cancelled.reason,
            })}
          </p>
        )}
      </div>
      {row.remarks && <RemarksBlock remarks={row.remarks} />}
      <div className={cn("shrink-0 text-right", cancelled && "text-muted-foreground line-through decoration-1")}>
        <p className={cn("text-sm font-medium", overdue && "text-destructive")}>
          {relativeToToday(row.dueAt)}
        </p>
        <p className="text-muted-foreground text-xs">{formatDue(row.dueAt)}</p>
        {row.missedSince && !cancelled && (
          <p className="text-destructive text-xs">First due {formatDate(row.missedSince)}</p>
        )}
      </div>
      {row.assignedToName && (
        <p className="text-muted-foreground hidden w-28 shrink-0 truncate text-right text-xs lg:block">
          {row.assignedToName}
        </p>
      )}
      <RowActions
        menuLabel={`Actions for ${row.leadName}`}
        actions={[
          !!row.phone && {
            key: "call",
            label: "Call",
            icon: <Phone />,
            href: telHref(row.phone),
            inline: "always",
            iconOnly: true,
            variant: "ghost",
          },
          !!row.phone && {
            key: "whatsapp",
            label: "WhatsApp",
            icon: <MessageCircle />,
            href: whatsappHref(row.phone),
            external: true,
            inline: "medium",
            iconOnly: true,
            variant: "ghost",
          },
          canAct &&
            mine && {
              key: "complete",
              label: "Complete",
              icon: <Check />,
              onSelect: onComplete,
              inline: "medium",
            },
          canAct &&
            !mine && {
              key: "take-over",
              label: "Take over",
              icon: <Hand />,
              loading: takeOver.isPending,
              onSelect: () => takeOver.mutate({ leadApiId: row.leadApiId!, followupId: row.followupId! }),
              inline: "medium",
            },
          canAct &&
            mine && {
              key: "cancel",
              label: "Cancel follow-up",
              icon: <Ban />,
              onSelect: onCancel,
              inline: "wide",
              iconOnly: true,
              variant: "ghost",
              className: "text-muted-foreground",
            },
          { key: "open", label: "Open", icon: <Eye />, onSelect: onOpen, inline: "menu", separator: true },
        ]}
      />
    </div>
  );
}

export default function FollowUpsPage() {
  const { can } = useRole();
  const canComplete = can("followups.complete");
  const { user } = useAuth();
  const isMine = useIsMine();
  // Mine first: the signed-in user's follow-ups; Everyone shows all of them.
  const [whose, setWhose] = useState<"mine" | "everyone">("mine");
  const [search, setSearch] = useState("");
  const [view, setView] = useState<View>("all");
  const [kind, setKind] = useState<"all" | "payment" | "other">("all");
  const [date, setDate] = useState("");
  const [course, setCourse] = useState("all");
  const [origin, setOrigin] = useState<ApiLeadOrigin | "">("");
  const coursesQ = useCourses(1, 100, "");
  const courseOptions = (coursesQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name }));
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [pickerOpen, setPickerOpen] = useState(false);
  // The follow-up open in the side panel; a link can open one (?followup=&lead=).
  const [params, setParams] = useSearchParams();
  const linked = Number(params.get("followup"));
  const linkedLead = Number(params.get("lead"));
  const [panel, setPanel] = useState<FollowUpTarget | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  // Also when a notification is clicked while this page is open.
  useEffect(() => {
    if (!linked || !linkedLead) return;
    setPanel({ leadId: String(linkedLead), leadApiId: linkedLead, followupId: linked });
    setPanelOpen(true);
  }, [linked, linkedLead]);
  function openPanel(row: FollowUpRow) {
    if (row.leadApiId == null || row.followupId == null) return;
    setPanel({ leadId: row.leadId, leadApiId: row.leadApiId, followupId: row.followupId });
    setPanelOpen(true);
  }
  const [completing, setCompleting] = useState<CompleteTarget | null>(null);
  const [cancelling, setCancelling] = useState<{
    leadApiId: number;
    followupId: number;
    leadName: string;
    purpose?: string;
  } | null>(null);
  function cancelRow(row: FollowUpRow) {
    if (row.leadApiId == null || row.followupId == null) return;
    setCancelling({ leadApiId: row.leadApiId, followupId: row.followupId, leadName: row.leadName, purpose: row.purpose });
  }
  function completeRow(row: FollowUpRow) {
    if (row.leadApiId == null || row.followupId == null) return;
    setCompleting({
      leadApiId: row.leadApiId,
      followupId: row.followupId,
      leadName: row.leadName,
      purpose: row.purpose,
      time: splitFollowUp(row.dueAt).time,
      isConverted: row.isConverted,
      statusId: row.statusId,
      courseId: row.courseId,
      courseName: row.payment ? undefined : row.courseName,
    });
  }
  function closePanel() {
    setPanelOpen(false);
    if (params.has("followup")) {
      params.delete("followup");
      params.delete("lead");
      setParams(params, { replace: true });
    }
  }
  const { rows, count, counts, isLoading } = useFollowUps({
    page,
    pageSize,
    search,
    due: view === "all" || view === "missed" || view === "cancelled" ? undefined : view,
    missed: view === "missed",
    cancelled: view === "cancelled",
    kind: kind === "all" ? undefined : kind,
    date,
    course: course === "all" ? undefined : course,
    origin: origin || undefined,
    assignedTo: whose === "mine" && user?.id != null ? Number(user.id) : undefined,
  });

  // This page's rows, grouped; the section counts are for every page.
  const grouped = {
    cancelled: rows,
    overdue: rows.filter((r) => r.bucket === "overdue"),
    today: rows.filter((r) => r.bucket === "today"),
    upcoming: rows.filter((r) => r.bucket === "upcoming"),
  };
  // Tomorrow is part of upcoming.
  const sections =
    view === "cancelled"
      ? [{ key: "cancelled" as const, label: "Cancelled", tone: "text-muted-foreground", count }]
      : view === "tomorrow"
      ? [{ key: "upcoming" as const, label: "Tomorrow", tone: "text-brand", count: counts.tomorrow ?? 0 }]
      : view === "missed"
        ? BUCKETS.map((b) => ({ ...b, count: grouped[b.key].length }))
        : BUCKETS.filter((b) => view === "all" || b.key === view).map((b) => ({ ...b, count: counts[b.key] }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Follow-ups</h1>
        <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
          Scheduled touchpoints across all leads, soonest first.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-3">
          <Tabs
            value={whose}
            onValueChange={(v) => {
              setWhose(v as typeof whose);
              setPage(1);
            }}
          >
            <TabsList>
              <TabsTrigger value="mine">Mine</TabsTrigger>
              <TabsTrigger value="everyone">Everyone</TabsTrigger>
            </TabsList>
          </Tabs>
          <Tabs
            value={view}
            onValueChange={(v) => {
              setView(v as View);
              if (v !== "all") setDate("");
              setPage(1);
            }}
          >
            <TabsList>
              <TabsTrigger value="all">All ({counts.total})</TabsTrigger>
              <TabsTrigger value="overdue">Overdue ({counts.overdue})</TabsTrigger>
              <TabsTrigger value="today">Today ({counts.today})</TabsTrigger>
              <TabsTrigger value="tomorrow">Tomorrow ({counts.tomorrow ?? 0})</TabsTrigger>
              <TabsTrigger value="upcoming">Upcoming ({counts.upcoming})</TabsTrigger>
              <TabsTrigger value="missed" className="data-[state=active]:text-destructive">
                Missed ({counts.missed ?? 0})
              </TabsTrigger>
              <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
            </TabsList>
          </Tabs>
          <FilterDate
            label="Date"
            value={date}
            onChange={(v) => {
              setDate(v);
              if (v) setView("all");
              setPage(1);
            }}
          />
          <FilterSelect
            label="Course"
            value={course}
            onChange={(v) => {
              setCourse(v);
              setPage(1);
            }}
            allLabel="All courses"
            options={courseOptions}
          />
          <Select
              value={kind}
              onValueChange={(v) => {
                setKind(v as typeof kind);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-36 rounded-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="payment">Payment</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          {canComplete && (
            <Button aria-keyshortcuts="N" size="sm" variant="outline" onClick={() => setPickerOpen(true)}>
              <Plus /> Add follow-up
            </Button>
          )}
        </div>
        <div className="relative max-w-sm min-w-[14rem] flex-1">
          <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
          <Input
            placeholder="Search by lead, phone, purpose, or counselor"
            className="pl-9"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="-mt-2 flex flex-wrap items-center gap-1.5">
        <Chip active={!origin} onClick={() => { setOrigin(""); setPage(1); }}>
          All leads
        </Chip>
        {KEY_ORIGINS.map((o) => {
          const Icon = ORIGINS[o].icon;
          return (
            <Chip
              key={o}
              active={origin === o}
              className={cn(origin === o && ORIGINS[o].badge)}
              onClick={() => {
                setOrigin(origin === o ? "" : o);
                setPage(1);
              }}
            >
              <span className={cn("size-2 rounded-full", ORIGINS[o].accent)} aria-hidden />
              <Icon /> {ORIGINS[o].label}
            </Chip>
          );
        })}
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : count === 0 ? (
        <div className="text-muted-foreground rounded-xl border border-dashed py-16 text-center">
          <CalendarClock className="mx-auto size-8 opacity-40" />
          <p className="mt-2 text-sm">
            {view === "cancelled"
              ? "No cancelled follow-ups."
              : view === "all" && !date && course === "all" && !origin
                ? "No follow-ups scheduled."
                : "No follow-ups found."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {sections.map(({ key, label, tone, count: sectionCount }) => {
            const items = grouped[key];
            if (items.length === 0) return null;
            return (
              <section
                key={key}
                className="bg-card overflow-hidden rounded-lg border"
              >
                <div className="flex items-center justify-between border-b px-4 py-2.5">
                  <h2 className={cn("text-sm font-semibold", tone)}>{label}</h2>
                  <span className="text-muted-foreground text-xs font-medium">{sectionCount}</span>
                </div>
                <div className="divide-border divide-y">
                  {items.map((row) => (
                    <FollowUpItem
                      key={row.key}
                      row={row}
                      canComplete={canComplete}
                      mine={isMine(row.assignedToId)}
                      active={panelOpen && panel?.followupId === row.followupId}
                      onOpen={() => openPanel(row)}
                      onComplete={() => completeRow(row)}
                      onCancel={() => cancelRow(row)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
          <ListPager
            page={page}
            pageSize={pageSize}
            count={count}
            noun="follow-ups"
            onPage={setPage}
            onPageSize={(n) => {
              setPageSize(n);
              setPage(1);
            }}
          />
        </div>
      )}

      <FollowUpPanel target={panel} open={panelOpen} onClose={closePanel} />

      <CompleteFollowUpDialog open={completing != null} onClose={() => setCompleting(null)} target={completing} />
      <CancelFollowUpDialog target={cancelling} onClose={() => setCancelling(null)} />

      <ScheduleFollowUpDialog
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        allowLeadPick
      />
    </div>
  );
}
