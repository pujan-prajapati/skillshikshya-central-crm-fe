import { AlertTriangle, ArrowRightLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Chip } from "@/components/chips";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useWorkspace } from "@/context/workspace";
import { useTransferLeads, useTransferPreview } from "@/hooks/use-leads";
import { useCounselors } from "@/hooks/use-users";
import { apiErrorMessage } from "@/lib/api";
import type { ApiTransferStaysBehind } from "@/types/leads-api";

const KEEP = "keep";
const NONE = "none";

function count(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Stays in B2C: 1 enrollment, 3 payments, 2 invoices." and the dues follow-ups that go along. */
function staysBehindLines(stays: ApiTransferStaysBehind, here: string): string[] {
  const parts = [
    stays.enrollments ? count(stays.enrollments, "enrollment") : "",
    stays.payments ? count(stays.payments, "payment") : "",
    stays.invoices ? count(stays.invoices, "invoice") : "",
    stays.certificates ? count(stays.certificates, "certificate") : "",
  ].filter(Boolean);
  const lines = parts.length ? [`Stays in ${here}: ${parts.join(", ")}.`] : [];
  if (stays.dues_followups_moving > 0) {
    lines.push(`${count(stays.dues_followups_moving, "dues follow-up")} ${stays.dues_followups_moving === 1 ? "goes" : "go"} along.`);
  }
  return lines;
}

/**
 * Move leads or students to another workspace (B2C → Master class): pick it,
 * the counselor there and write why. The lead's history goes with it. For a
 * student only the student moves: enrollments, payments, invoices, batch seats
 * and certificates stay here, still linked.
 */
export function TransferDialog({
  open,
  leads = [],
  students = [],
  asStudents = false,
  onClose,
  onMoved,
}: {
  open: boolean;
  /** By lead id. */
  leads?: { id: number; name: string }[];
  /** By student id (Students page, batch sheet); each means its lead. */
  students?: { id: number; name: string }[];
  /** Word them as students though sent by lead id (the batch sheet: every row has a lead). */
  asStudents?: boolean;
  onClose: () => void;
  /** After the move, with the lead ids that left this workspace. */
  onMoved?: (ids: number[]) => void;
}) {
  const { workspace: here, workspaces } = useWorkspace();
  const others = workspaces.filter((w) => w.slug !== here?.slug);
  const [target, setTarget] = useState<string | null>(null);
  const [counselor, setCounselor] = useState(KEEP);
  const [note, setNote] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    setTarget(others.length === 1 ? others[0].slug : null);
    setCounselor(KEEP);
    setNote("");
    // Only when it opens: the workspaces don't change while it is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const picked = { leads: leads.map((l) => l.id), students: students.map((s) => s.id) };
  const preview = useTransferPreview(picked, target, open);
  const counselorsQ = useCounselors("", open && target != null, target ?? undefined);
  const move = useTransferLeads();

  const rows = preview.data?.leads ?? [];
  const movable = rows.filter((r) => r.reason == null);
  const staying = rows.filter((r) => r.reason != null);
  const twins = movable.filter((r) => r.same_phone != null);
  const leftBehind = movable.filter((r) => !r.counselor_stays && r.counselor);
  const targetName = others.find((w) => w.slug === target)?.name ?? "";
  const total = leads.length + students.length;
  const single = total === 1;
  const onlyStudents = asStudents || leads.length === 0;
  const noun = onlyStudents ? "students" : "leads";
  const hereName = here?.name ?? "this workspace";
  // Students "move"; leads keep the word they always had.
  const verb = onlyStudents ? "Move" : "Transfer";
  const text = note.trim();
  const ready = target != null && text.length > 0 && movable.length > 0 && !preview.isFetching;

  function save() {
    if (!ready || target == null) return;
    move.mutate(
      {
        leads: movable.map((r) => r.id),
        workspace: target,
        note: text,
        ...(counselor === KEEP ? {} : { counselor: counselor === NONE ? null : Number(counselor) }),
      },
      {
        onSuccess: (result) => {
          const moved = result.moved.length;
          const open = moved === 1 ? `/leads/${result.moved[0]}?workspace=${target}` : `/leads?workspace=${target}`;
          toast.success(
            moved === 1 ? `Moved to ${result.workspace.name}` : `${moved} ${noun} moved to ${result.workspace.name}`,
            {
              description: result.skipped.length ? `${result.skipped.length} stayed here` : undefined,
              action: { label: "Open", onClick: () => navigate(open) },
            },
          );
          onMoved?.(result.moved);
          onClose();
        },
        onError: (e) => toast.error(apiErrorMessage(e, "Could not transfer")),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !move.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {single ? `${verb} to another workspace` : `${verb} ${total} ${noun}`}
          </DialogTitle>
          <DialogDescription className={single ? undefined : "sr-only"}>
            {single ? (leads[0] ?? students[0])?.name : "To another workspace"}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="space-y-2">
            <Label required>Workspace</Label>
            <div className="flex flex-wrap gap-1.5">
              {others.map((w) => (
                <Chip key={w.slug} active={target === w.slug} onClick={() => setTarget(w.slug)}>
                  {w.name}
                </Chip>
              ))}
            </div>
          </div>

          {target != null &&
            (preview.isLoading ? (
              <Skeleton className="h-12 w-full rounded-lg" />
            ) : preview.isError ? (
              <p className="text-destructive text-sm">{apiErrorMessage(preview.error, `Could not check the ${noun}`)}</p>
            ) : (
              <div className="space-y-2">
                {!single && (
                  <p className="text-sm font-medium">
                    {movable.length} of {rows.length} can move
                  </p>
                )}
                {staying.length > 0 && (
                  <ul className="border-destructive/30 bg-destructive/5 space-y-1 rounded-lg border px-3 py-2 text-sm">
                    {staying.map((r) => (
                      <li key={r.id}>
                        {!single && <span className="font-medium">{r.name}: </span>}
                        {r.reason}
                      </li>
                    ))}
                  </ul>
                )}
                {twins.length > 0 && (
                  <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
                    {twins.map((r) => (
                      <li key={r.id} className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                        <span>
                          {single ? "Same phone" : r.name}
                          {" in "}
                          {targetName}:{" "}
                          <a
                            href={`/leads/${r.same_phone!.id}?workspace=${target}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-medium underline underline-offset-2"
                          >
                            {r.same_phone!.name}
                          </a>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {movable.some((r) => r.stays_behind) && (
                  <ul className="bg-muted/40 space-y-1.5 rounded-lg border px-3 py-2 text-sm">
                    {movable
                      .filter((r) => r.stays_behind)
                      .map((r) => {
                        const lines = staysBehindLines(r.stays_behind!, hereName);
                        return (
                          <li key={r.id}>
                            <span className="font-medium">{r.name}</span>
                            {lines.length ? (
                              lines.map((line) => (
                                <span key={line} className="text-muted-foreground block text-xs">
                                  {line}
                                </span>
                              ))
                            ) : (
                              <span className="text-muted-foreground block text-xs">Only the student moves.</span>
                            )}
                          </li>
                        );
                      })}
                  </ul>
                )}
              </div>
            ))}

          {target != null && movable.length > 0 && (
            <div className="space-y-2">
              <Label htmlFor="transfer-counselor">Counselor</Label>
              <Select value={counselor} onValueChange={setCounselor}>
                <SelectTrigger id="transfer-counselor" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={KEEP}>
                    {single && movable[0]?.counselor && movable[0].counselor_stays
                      ? `Keep ${movable[0].counselor.name}`
                      : "Keep counselor"}
                  </SelectItem>
                  <SelectItem value={NONE}>No counselor</SelectItem>
                  {(counselorsQ.data?.results ?? []).map((u) => (
                    <SelectItem key={u.id} value={String(u.id)}>
                      {u.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {counselor === KEEP && leftBehind.length > 0 && (
                <p className="text-xs text-amber-700">
                  {[...new Set(leftBehind.map((r) => r.counselor!.name))].join(", ")} can't open {targetName}
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="transfer-note" required>
              Note
            </Label>
            <Textarea
              id="transfer-note"
              value={note}
              maxLength={2000}
              rows={3}
              placeholder="Why it moves"
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </form>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={move.isPending}>
            Cancel
          </Button>
          <Button variant="brand" onClick={save} disabled={!ready} loading={move.isPending}>
            <ArrowRightLeft /> {verb}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
