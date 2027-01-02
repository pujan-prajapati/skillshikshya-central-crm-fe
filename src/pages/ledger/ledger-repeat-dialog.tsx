import axios from "axios";
import { useEffect, useState } from "react";
import { ShiftChips } from "@/components/shift-chips";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCourseBatches } from "@/hooks/use-batches";
import { useCourses } from "@/hooks/use-courses";
import { useLedgerRepeat } from "@/hooks/use-leads";
import { apiErrorMessage } from "@/lib/api";
import { batchOption, takesNoOne } from "@/lib/seats";
import { needsShift } from "@/lib/shifts";
import type { ApiLedgerLead } from "@/types/leads-api";

/**
 * Ledger › Repeat batch: someone the old sheet shows as Enrolled joined before
 * the CRM, so they have no enrollment here to repeat. They get a free,
 * confirmed seat marked as a repeat: no fee, no invoice, no payment.
 */
export function LedgerRepeatDialog({ lead, onClose }: { lead: ApiLedgerLead | null; onClose: () => void }) {
  const open = lead != null;
  const [course, setCourse] = useState("");
  const [courseName, setCourseName] = useState("");
  const [courseSearch, setCourseSearch] = useState("");
  const [batch, setBatch] = useState("");
  const [shift, setShift] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const repeat = useLedgerRepeat();

  const coursesQ = useCourses(1, 20, courseSearch);
  const courseOptions = (coursesQ.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name }));
  const batchesQ = useCourseBatches(
    { course: Number(course), status: ["upcoming", "running"], is_active: true, page_size: 100 },
    open && !!course,
  );
  const batches = batchesQ.data?.results ?? [];
  const picked = batches.find((b) => String(b.id) === batch);
  const shiftMissing = !!batch && needsShift(picked) && !shift;

  // Start on the lead's own course, when it has one.
  useEffect(() => {
    if (!lead) return;
    setCourse(lead.primary_course != null ? String(lead.primary_course) : "");
    setCourseName(lead.primary_course_name ?? "");
    setCourseSearch("");
    setBatch("");
    setShift("");
    setReason("");
    setError(null);
  }, [lead]);

  function submit() {
    if (!lead || !batch || shiftMissing) return;
    setError(null);
    repeat.mutate(
      {
        leadId: lead.id,
        body: {
          batch: Number(batch),
          ...(shift ? { shift: Number(shift) } : {}),
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        },
      },
      {
        onSuccess: onClose,
        // "Already has a … enrollment", "only someone the sheet shows as Enrolled", full or closed batch.
        onError: (e) => {
          const data = axios.isAxiosError(e) ? e.response?.data : null;
          const shiftError = data && typeof data === "object" && "shift" in data;
          setError(apiErrorMessage(e, "Could not add the repeat seat"));
          if (shiftError) setShift("");
        },
      },
    );
  }

  const batchName = picked?.name;
  const reasonHint =
    courseName && batchName
      ? `Left blank: "Repeats ${courseName} in ${batchName} (enrolled before the CRM)"`
      : "Optional";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Repeat a batch</DialogTitle>
          <DialogDescription>
            {lead?.full_name || "They"} enrolled before the CRM. They get a free seat, marked as a repeat: no fee,
            invoice or payment. They become a student and leave Ledger.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-1">
          <div className="grid min-w-0 gap-2">
            <Label required>Course</Label>
            <Combobox
              value={course}
              onChange={(v) => {
                setCourse(v);
                setCourseName(courseOptions.find((o) => o.value === v)?.label ?? "");
                setBatch("");
                setShift("");
                setError(null);
              }}
              options={courseOptions}
              placeholder="Pick a course"
              searchPlaceholder="Search courses…"
              emptyText="No course found."
              onSearchChange={setCourseSearch}
              loading={coursesQ.isFetching}
              selectedLabel={courseName || undefined}
            />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label required>Batch</Label>
            <Select
              value={batch || undefined}
              onValueChange={(v) => {
                setBatch(v);
                setShift("");
                setError(null);
              }}
              disabled={!course || batchesQ.isLoading}
            >
              <SelectTrigger className="min-w-0 [&>span]:truncate">
                <SelectValue
                  placeholder={!course ? "Pick a course first" : batchesQ.isLoading ? "Loading batches…" : "Select batch"}
                />
              </SelectTrigger>
              <SelectContent>
                {batches.map((b) => (
                  <SelectItem key={b.id} value={String(b.id)} disabled={takesNoOne(b)}>
                    {batchOption(b)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!!course && !batchesQ.isLoading && batches.length === 0 && (
              <p className="text-muted-foreground text-xs">No open batch of this course.</p>
            )}
          </div>
          <ShiftChips batch={picked} value={shift} onChange={setShift} />
          <div className="grid gap-2">
            <Label htmlFor="ledger-repeat-reason">Reason</Label>
            <Input
              id="ledger-repeat-reason"
              placeholder="Optional"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">{reasonHint}</p>
          </div>
          {error && (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="brand"
            loading={repeat.isPending}
            disabled={!batch || shiftMissing || repeat.isPending}
            onClick={submit}
          >
            Add repeat seat
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
