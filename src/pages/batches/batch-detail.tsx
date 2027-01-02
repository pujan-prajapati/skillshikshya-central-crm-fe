import { ArrowLeft, Award, CalendarDays, ChevronRight, MoreHorizontal, PencilLine, UserPlus } from "lucide-react";
import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { ReasonDialog } from "@/components/reason-dialog";
import { useCourseBatch } from "@/hooks/use-batches";
import { useShiftCompletion } from "@/hooks/use-certificates";
import { formatDate } from "@/lib/leads-format";
import { batchShift, shiftLabel } from "@/lib/time-slots";
import { cn } from "@/lib/utils";
import type { CourseBatch, CourseBatchShift } from "@/types";
import { BatchCertificatesPanel } from "./batch-certificates-panel";
import { BatchCloseDialog } from "./batch-close-dialog";
import { BatchInterestedPanel } from "./batch-interested-panel";
import { CompleteDialog } from "./complete-dialog";
import { BatchMoneyPanel } from "./batch-money-panel";
import { BatchSheet } from "./batch-sheet";
import { BatchStudentsPanel } from "./batch-students-panel";
import { CourseBatchDialog } from "./course-batch-dialog";
import { AddStudentToBatchDialog } from "../students/student-courses";
import { STATUS_BADGE } from "./status";

/** The batch's shifts, each with its students, and Mark complete / Reopen on each. */
function BatchShiftsList({
  batch,
  canChange,
}: {
  batch: CourseBatch;
  canChange: boolean;
}) {
  const [acting, setActing] = useState<{
    shift: CourseBatchShift;
    action: "complete" | "reopen";
  } | null>(null);
  const run = useShiftCompletion();
  const open = canChange && batch.status !== "closed";
  return (
    <div className="space-y-2">
      <p className="text-sm text-neutral-500">Shifts</p>
      <div className="divide-y rounded-lg border">
        {(batch.shifts ?? []).map((s) => (
          <div
            key={s.id}
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
          >
            <div className="flex items-center gap-2">
              <span className="font-medium">{shiftLabel(s)}</span>
              {s.completed_at && <Badge variant="secondary">Completed</Badge>}
            </div>
            <div className="flex items-center gap-3">
              <span className="text-muted-foreground text-sm tabular-nums">
                {s.students} {s.students === 1 ? "student" : "students"}
              </span>
              {open &&
                (s.completed_at ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActing({ shift: s, action: "reopen" })}
                  >
                    Reopen
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setActing({ shift: s, action: "complete" })}
                  >
                    <Award /> Mark complete
                  </Button>
                ))}
            </div>
          </div>
        ))}
      </div>
      <CompleteDialog
        open={acting?.action === "complete"}
        onClose={() => setActing(null)}
        title="Mark shift complete"
        description={
          acting
            ? `${acting.shift.name} · ${acting.shift.studying} ${acting.shift.studying === 1 ? "student gets" : "students get"} a certificate`
            : undefined
        }
        courseId={batch.course}
        pending={run.isPending}
        onConfirm={(reason, send, extras) =>
          acting &&
          run.mutate(
            { batchId: batch.id, shiftId: acting.shift.id, action: "complete", reason, send, extras },
            { onSuccess: () => setActing(null) },
          )
        }
      />
      <ReasonDialog
        open={acting?.action === "reopen"}
        onClose={() => setActing(null)}
        title="Reopen shift"
        description={acting ? `${acting.shift.name} · certificates are cancelled` : undefined}
        confirmLabel="Reopen"
        destructive
        pending={run.isPending}
        onConfirm={(reason) =>
          acting &&
          run.mutate(
            { batchId: batch.id, shiftId: acting.shift.id, action: "reopen", reason },
            { onSuccess: () => setActing(null) },
          )
        }
      />
    </div>
  );
}

/** The Batch details panel starts closed; the choice is kept on this device. */
const DETAILS_KEY = "batch-details-open";

function useDetailsOpen() {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(DETAILS_KEY) === "1";
    } catch {
      return false;
    }
  });
  const toggle = () =>
    setOpen((was) => {
      try {
        localStorage.setItem(DETAILS_KEY, was ? "0" : "1");
      } catch {
        // Storage can be off (private mode): the panel still opens and closes.
      }
      return !was;
    });
  return [open, toggle] as const;
}

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-sm text-neutral-500">{label}</p>
      <div className="mt-1 text-sm font-medium">{children}</div>
    </div>
  );
}

function Seats({ batch }: { batch: CourseBatch }) {
  const taken = batch.seats_taken ?? 0;
  const full = batch.capacity != null && batch.seats_left === 0;
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      {batch.capacity == null ? taken : `${taken} / ${batch.capacity}`}
      {batch.capacity == null && <Badge variant="warning">No seats set</Badge>}
      {full && <Badge variant="warning">Full</Badge>}
    </span>
  );
}

export default function BatchDetailPage() {
  const { id } = useParams();
  const { hasPerm } = useAuth();
  const {
    data: batch,
    isLoading,
    isError,
  } = useCourseBatch(id ? Number(id) : null);
  const [editing, setEditing] = useState(false);
  const canChange = hasPerm("course.change_coursebatch");
  const seesMoney = hasPerm("course.view_batchcost");
  const seesCertificates = hasPerm("lead.view_enrollment");
  const [completing, setCompleting] = useState(false);
  const [adding, setAdding] = useState(false);
  const { can } = useRole();
  const canAdd = can("enrollment.create") && hasPerm("student.view_student");
  const seesInterested = hasPerm("lead.view_lead");
  const [detailsOpen, toggleDetails] = useDetailsOpen();
  // The open tab is in the address (?tab=certificates), so a toast can link to it.
  const [params, setParams] = useSearchParams();
  const tabs = ["students", "interested", "money", "certificates"];
  const wanted = params.get("tab") ?? "students";
  const allowed =
    (wanted === "interested" && seesInterested) ||
    (wanted === "money" && seesMoney) ||
    (wanted === "certificates" && seesCertificates) ||
    wanted === "students";
  const shownTab = tabs.includes(wanted) && allowed ? wanted : "students";
  const setTab = (tab: string) =>
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (tab === "students") next.delete("tab");
        else next.set("tab", tab);
        return next;
      },
      { replace: true },
    );
  const back = (
    <Link
      to={batch ? `/batches/course/${batch.course}` : "/batches"}
      className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm"
    >
      <ArrowLeft className="size-4" /> {batch?.course_name ?? "Batches"}
    </Link>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-40 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !batch) {
    return (
      <div className="space-y-6">
        {back}
        <div className="flex min-h-[40dvh] items-center justify-center">
          <h1 className="text-xl font-semibold">Batch not found</h1>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {back}

      <Card className="gap-0 p-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-xl leading-7 font-semibold tracking-[-0.4px]">
              {batch.batch_number ? `Batch ${batch.batch_number}` : batch.coursebatch_id}
              <span className="text-muted-foreground font-normal"> · {batch.name}</span>
            </h1>
            <Badge variant={STATUS_BADGE[batch.status] ?? "outline"}>
              {batch.status_display ?? batch.status}
            </Badge>
            {!batch.is_active && <Badge variant="secondary">Inactive</Badge>}
            <span className="text-muted-foreground inline-flex items-center gap-1.5 text-sm tabular-nums">
              <CalendarDays className="size-4" />
              {batch.start_date ? formatDate(batch.start_date) : "No start date"}
              {batch.end_date ? ` → ${formatDate(batch.end_date)}` : ""}
            </span>
          </div>
          {(canChange || canAdd) && (
            <div className="flex flex-wrap items-center gap-2">
              {canAdd && batch.status !== "closed" && (
                <Button size="sm" variant="brand" onClick={() => setAdding(true)}>
                  <UserPlus /> Add student
                </Button>
              )}
              {canChange && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="outline" className="size-8" aria-label="Batch actions">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(true)}>
                      <PencilLine /> Edit
                    </DropdownMenuItem>
                    {batch.status !== "closed" && (
                      <DropdownMenuItem onSelect={() => setCompleting(true)}>
                        <Award /> Mark batch complete
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={toggleDetails}
          className="text-muted-foreground hover:text-foreground flex w-full items-center gap-1.5 border-t px-5 py-2 text-left text-sm"
        >
          <ChevronRight className={cn("size-4 transition-transform", detailsOpen && "rotate-90")} />
          Batch details
          {!detailsOpen && (
            <span className="truncate tabular-nums">
              {" · "}
              {[
                batch.mode_display ?? batch.mode,
                batch.capacity == null
                  ? `${batch.seats_taken ?? 0} students`
                  : `${batch.seats_taken ?? 0} / ${batch.capacity} seats`,
                batch.trainer,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          )}
        </button>
        {detailsOpen && (
          <div className="space-y-5 border-t px-5 py-4">
            <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
              <Fact label="Course">{batch.course_name ?? "—"}</Fact>
              {(batch.shifts?.length ?? 0) <= 1 && (
                <Fact label="Shift">{batchShift(batch) ?? "—"}</Fact>
              )}
              <Fact label="Starts">
                {batch.start_date ? formatDate(batch.start_date) : "—"}
              </Fact>
              <Fact label="Ends">
                {batch.end_date ? formatDate(batch.end_date) : "—"}
              </Fact>
              <Fact label="Mode">{batch.mode_display ?? batch.mode}</Fact>
              <Fact label="Seats">
                <Seats batch={batch} />
              </Fact>
              <Fact label="Free seats">
                {batch.capacity == null ? "—" : (batch.seats_left ?? 0)}
              </Fact>
              <Fact label="Pending">{batch.waiting_count ?? 0}</Fact>
              <Fact label="Trainer">{batch.trainer || "—"}</Fact>
            </div>
            {(batch.shifts?.length ?? 0) > 1 && (
              <BatchShiftsList batch={batch} canChange={canChange} />
            )}
          </div>
        )}
      </Card>

      <Card className="gap-0 overflow-hidden py-0">
        <Tabs value={shownTab} onValueChange={setTab}>
          <TabsList className="h-auto w-full justify-start gap-1 rounded-none border-b bg-transparent p-2">
            <TabsTrigger value="students">Students</TabsTrigger>
            {seesInterested && <TabsTrigger value="interested">Interested</TabsTrigger>}
            {seesMoney && <TabsTrigger value="money">Money</TabsTrigger>}
            {seesCertificates && (
              <TabsTrigger value="certificates">Certificates</TabsTrigger>
            )}
          </TabsList>
          <div className="p-5">
            <TabsContent value="students" className="space-y-6">
              <BatchSheet batch={batch} />
              <BatchStudentsPanel batchId={batch.id} shifts={batch.shifts ?? []} extrasOnly />
            </TabsContent>
            {seesInterested && (
              <TabsContent value="interested">
                <BatchInterestedPanel batchId={batch.id} />
              </TabsContent>
            )}
            {seesCertificates && (
              <TabsContent value="certificates">
                <BatchCertificatesPanel
                  batchId={batch.id}
                  canSend={hasPerm("lead.change_enrollment")}
                />
              </TabsContent>
            )}
            {seesMoney && (
              <TabsContent value="money">
                <BatchMoneyPanel
                  batch={batch}
                  canAddCost={hasPerm("course.add_batchcost")}
                  canVoidCost={hasPerm("course.change_batchcost")}
                  canClose={canChange}
                />
              </TabsContent>
            )}
          </div>
        </Tabs>
      </Card>

      <AddStudentToBatchDialog
        batch={batch}
        open={adding}
        onClose={() => setAdding(false)}
      />
      <CourseBatchDialog
        open={editing}
        onClose={() => setEditing(false)}
        courseBatch={batch}
      />
      <BatchCloseDialog
        batch={batch}
        open={completing}
        onClose={() => setCompleting(false)}
        title="Mark batch complete"
      />
    </div>
  );
}
