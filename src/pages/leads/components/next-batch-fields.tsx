import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCourseBatches } from "@/hooks/use-batches";
import { formatDate, nepalToday } from "@/lib/leads-format";
import {
  EMPTY_NEXT_BATCH,
  NO_BATCH,
  type NextBatchDraft,
  type NextBatchErrors,
  nextBatchBody,
  nextBatchErrorsOf,
  nextBatchProblems,
  nextBatchToast,
} from "@/lib/next-batch";
import type { ApiLeadAction, ApiNextBatchBody } from "@/types/leads-api";
import { cn } from "@/lib/utils";

/**
 * Interested in next batch: which batch (an upcoming or running one of the
 * lead's course, or "Batch not created yet") and the day it starts. A batch
 * with a date gives its own; otherwise the date is typed.
 */
export function NextBatchFields({
  courseId,
  value,
  onChange,
  errors = {},
  className,
}: {
  /** The lead's course; without one only "Batch not created yet" is offered. */
  courseId?: number | null;
  value: NextBatchDraft;
  onChange: (draft: NextBatchDraft) => void;
  errors?: NextBatchErrors;
  className?: string;
}) {
  const batchesQ = useCourseBatches(
    { course: courseId ?? undefined, status: ["upcoming", "running"], is_active: true, page_size: 100, ordering: "start_date" },
    courseId != null,
  );
  const batches = useMemo(() => (courseId != null ? (batchesQ.data?.results ?? []) : []), [batchesQ.data, courseId]);
  const options = [
    ...batches.map((b) => ({
      value: String(b.id),
      label: b.start_date ? `${b.name} · starts ${formatDate(b.start_date)}` : b.name,
    })),
    { value: NO_BATCH, label: "Batch not created yet" },
  ];
  const picked = batches.find((b) => String(b.id) === value.batch);
  const fixedDate = picked?.start_date ?? null;

  // A batch's own date fills the field once it loads.
  useEffect(() => {
    if (fixedDate && value.startDate !== fixedDate) onChange({ ...value, startDate: fixedDate });
  }, [fixedDate, value, onChange]);

  function pick(id: string) {
    const batch = batches.find((b) => String(b.id) === id);
    onChange({
      batch: id,
      batchName: batch?.name,
      startDate: batch?.start_date ?? (id === NO_BATCH ? "" : value.startDate),
    });
  }

  return (
    <div className={cn("grid gap-3 rounded-lg border border-dashed p-3 sm:grid-cols-2", className)}>
      <div className="grid content-start gap-2">
        <Label required>Batch</Label>
        <Combobox
          value={value.batch}
          onChange={pick}
          options={options}
          loading={batchesQ.isLoading && courseId != null}
          placeholder="Which batch?"
          searchPlaceholder="Search batches…"
          emptyText="No upcoming batches."
          selectedLabel={value.batch === NO_BATCH ? "Batch not created yet" : value.batchName}
        />
        {errors.batch && <p className="text-destructive text-xs">{errors.batch}</p>}
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor="next-batch-start" required={!fixedDate}>
          Starts on
        </Label>
        <Input
          id="next-batch-start"
          type="date"
          min={nepalToday()}
          value={value.startDate}
          readOnly={!!fixedDate}
          disabled={!value.batch}
          aria-invalid={!!errors.start_date}
          className={cn(fixedDate && "bg-muted/50")}
          onChange={(e) => onChange({ ...value, startDate: e.target.value })}
        />
        {errors.start_date ? (
          <p className="text-destructive text-xs">{errors.start_date}</p>
        ) : (
          fixedDate && <p className="text-muted-foreground text-xs">From the batch.</p>
        )}
      </div>
    </div>
  );
}

/**
 * The side panel's Interested in next batch chip: asks which batch, then saves
 * the action with it. `mark` is useMarkAction's.
 */
export function NextBatchMark({
  action,
  courseId,
  courseName,
  pending,
  mark,
  onDone,
}: {
  action: ApiLeadAction;
  courseId?: number | null;
  courseName?: string | null;
  pending: boolean;
  mark: (
    action: ApiLeadAction,
    opts: { nextBatch?: ApiNextBatchBody; savedMessage?: string; onError?: (e: unknown) => void },
  ) => Promise<boolean>;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState<NextBatchDraft>(EMPTY_NEXT_BATCH);
  const [errors, setErrors] = useState<NextBatchErrors>({});
  const change = useCallback((d: NextBatchDraft) => {
    setDraft(d);
    setErrors({});
  }, []);

  async function save() {
    const problems = nextBatchProblems(draft);
    if (Object.keys(problems).length) {
      setErrors(problems);
      return;
    }
    const ok = await mark(action, {
      nextBatch: nextBatchBody(draft),
      savedMessage: nextBatchToast(draft, courseName),
      onError: (e) => setErrors(nextBatchErrorsOf(e)),
    });
    if (ok) onDone();
  }

  return (
    <div className="col-span-2 grid gap-2">
      <p className="text-sm font-medium">{action.name}: which batch?</p>
      <NextBatchFields courseId={courseId} value={draft} onChange={change} errors={errors} />
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="outline" disabled={pending} onClick={onDone}>
          Cancel
        </Button>
        <Button size="sm" variant="brand" loading={pending} disabled={pending} onClick={() => void save()}>
          Save
        </Button>
      </div>
    </div>
  );
}
