import { useState } from "react";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { useAddCounselling, useCounsellingNext } from "@/hooks/use-physical-counselling";
import { apiErrorMessage } from "@/lib/api";
import { followUpIso, nepalToday } from "@/lib/leads-format";
import { FOLLOW_UP_PURPOSES } from "@/lib/quick-times";
import { ActionChips } from "@/pages/leads/components/action-chips";
import { FollowUpWhenFields, OutcomeSelect, SuggestionChips } from "@/pages/leads/components/call-form-fields";
import type { CounsellingRemarksBody, CounsellingSession } from "@/types/physical-counselling";

/** The time now in Nepal, "14:05". */
function nepalTimeNow(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kathmandu",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
}

/**
 * Turning Visited office on asks for the session's remarks, then "What's next?".
 *
 * - With `onDraft` (a lead form, before the lead is saved): only the remarks;
 *   the form saves them with the lead.
 * - With `session`: starts at "What's next?" for that session.
 * - Otherwise: saving the remarks posts the session (which turns Visited
 *   office on), then the same dialog asks what's next.
 *
 * Mounted only while open, so each opening starts empty.
 */
export function PhysicalCounsellingDialog({
  open,
  onClose,
  leadId,
  leadName,
  converted,
  session,
  draft,
  onDraft,
}: {
  open: boolean;
  /** Cancel, Skip or done. `saved`: the remarks were saved (or kept as a draft). */
  onClose: (saved: boolean) => void;
  leadId?: number | null;
  leadName?: string;
  converted?: boolean;
  session?: CounsellingSession | null;
  /** The remarks kept so far, when editing a draft. */
  draft?: CounsellingRemarksBody | null;
  onDraft?: (body: CounsellingRemarksBody) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent className="sm:max-w-xl">
        {open && (
          <CounsellingSteps
            onClose={onClose}
            leadId={leadId ?? null}
            leadName={leadName}
            converted={converted}
            session={session ?? null}
            draft={draft ?? null}
            onDraft={onDraft}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function CounsellingSteps({
  onClose,
  leadId,
  leadName,
  converted,
  session: startSession,
  draft,
  onDraft,
}: {
  onClose: (saved: boolean) => void;
  leadId: number | null;
  leadName?: string;
  converted?: boolean;
  session: CounsellingSession | null;
  draft: CounsellingRemarksBody | null;
  onDraft?: (body: CounsellingRemarksBody) => void;
}) {
  const [session, setSession] = useState<CounsellingSession | null>(startSession);
  if (session) {
    return <NextStep session={session} leadName={leadName} converted={converted} onClose={() => onClose(true)} />;
  }
  return (
    <RemarksStep
      leadId={leadId}
      leadName={leadName}
      draft={draft}
      onCancel={() => onClose(false)}
      onDraft={
        onDraft &&
        ((body) => {
          onDraft(body);
          onClose(true);
        })
      }
      onSaved={setSession}
    />
  );
}

function RemarksStep({
  leadId,
  leadName,
  draft,
  onCancel,
  onDraft,
  onSaved,
}: {
  leadId: number | null;
  leadName?: string;
  draft: CounsellingRemarksBody | null;
  onCancel: () => void;
  onDraft?: (body: CounsellingRemarksBody) => void;
  onSaved: (session: CounsellingSession) => void;
}) {
  const [now] = useState(() => ({ date: nepalToday(), time: nepalTimeNow() }));
  const [remarks, setRemarks] = useState(draft?.remarks ?? "");
  const [when, setWhen] = useState(() => {
    const m = draft?.session_at?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
    return m ? { date: m[1], time: m[2] } : now;
  });
  const [error, setError] = useState("");
  const add = useAddCounselling();

  function save() {
    if (!remarks.trim()) {
      setError("Add the remarks of the counselling session.");
      return;
    }
    const changed = when.date !== now.date || when.time !== now.time;
    const body: CounsellingRemarksBody = {
      remarks: remarks.trim(),
      // Left at now: the server keeps the moment it is saved.
      ...(changed && when.date && { session_at: followUpIso(when.date, when.time || "12:00") }),
    };
    if (onDraft) {
      onDraft(body);
      return;
    }
    if (leadId == null) return;
    add.mutate(
      { leadId, body },
      {
        onSuccess: onSaved,
        onError: (e) => setError(apiErrorMessage(e, "Could not save the remarks")),
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Physical counselling remarks</DialogTitle>
        <DialogDescription>
          {onDraft
            ? "Saved with the lead. Visited office is turned on with them."
            : `What was discussed at the office${leadName ? ` with ${leadName}` : ""}. Saving turns Visited office on.`}
        </DialogDescription>
      </DialogHeader>
      <form
        id="counselling-remarks"
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="counselling-remarks-text" required>
            Remarks
          </Label>
          <Textarea
            id="counselling-remarks-text"
            rows={4}
            autoFocus
            value={remarks}
            aria-invalid={!!error}
            placeholder="e.g. Came with father, asked about the weekend batch and the fee in two parts"
            onChange={(e) => {
              setRemarks(e.target.value);
              setError("");
            }}
          />
          {error && <p className="text-destructive text-xs">{error}</p>}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="grid gap-2">
            <Label htmlFor="counselling-date">Date</Label>
            <Input
              id="counselling-date"
              type="date"
              value={when.date}
              max={now.date}
              onChange={(e) => setWhen((w) => ({ ...w, date: e.target.value }))}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="counselling-time">Time</Label>
            <Input
              id="counselling-time"
              type="time"
              value={when.time}
              onChange={(e) => setWhen((w) => ({ ...w, time: e.target.value }))}
            />
          </div>
        </div>
      </form>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={add.isPending}>
          Cancel
        </Button>
        <Button type="submit" form="counselling-remarks" variant="brand" disabled={add.isPending}>
          {add.isPending ? "Saving…" : onDraft ? "Keep remarks" : "Save remarks"}
        </Button>
      </DialogFooter>
    </>
  );
}

/** Step 2: the lead's status, an action and an optional follow-up. Skip closes. */
function NextStep({
  session,
  leadName,
  converted,
  onClose,
}: {
  session: CounsellingSession;
  leadName?: string;
  converted?: boolean;
  onClose: () => void;
}) {
  const [status, setStatus] = useState("");
  const [action, setAction] = useState<number | null>(null);
  const [notInterested, setNotInterested] = useState(false);
  const [fu, setFu] = useState({ date: "", time: "", purpose: "" });
  const next = useCounsellingNext();
  const followUp = !notInterested && !!fu.date;
  const picked = !!status || action != null || followUp;

  function save() {
    if (!picked) return;
    next.mutate(
      {
        leadId: session.lead,
        sessionId: session.id,
        body: {
          ...(status && { status: Number(status) }),
          ...(action != null && { action }),
          ...(followUp && { followup_at: followUpIso(fu.date, fu.time), purpose: fu.purpose.trim() }),
        },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>What's next?</DialogTitle>
        <DialogDescription>
          Remarks saved{leadName ? ` for ${leadName}` : ""}. Pick the lead's status, an action or a follow-up, or skip.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4">
        <div className="grid gap-2">
          <Label>Status</Label>
          <OutcomeSelect value={status} onChange={setStatus} placeholder="Keep the status" />
        </div>
        <div className="grid gap-2">
          <Label>Action</Label>
          <ActionChips
            value={action}
            converted={converted}
            onChange={(a) => {
              setAction(a?.id ?? null);
              // A lead marked not interested gets no follow-up.
              setNotInterested(a?.kind === "not_interested");
            }}
          />
        </div>
        {!notInterested && (
          <>
            <div className="grid grid-cols-2 gap-4">
              <FollowUpWhenFields
                dateLabel="Follow-up"
                date={fu.date}
                time={fu.time}
                onDate={(v) => setFu((f) => ({ ...f, date: v }))}
                onTime={(v) => setFu((f) => ({ ...f, time: v }))}
              />
            </div>
            {fu.date && (
              <div className="grid gap-2">
                <Label htmlFor="counselling-purpose">Purpose</Label>
                <Input
                  id="counselling-purpose"
                  value={fu.purpose}
                  placeholder="After physical counselling"
                  onChange={(e) => setFu((f) => ({ ...f, purpose: e.target.value }))}
                />
                <SuggestionChips
                  options={FOLLOW_UP_PURPOSES}
                  value={fu.purpose}
                  onChange={(v) => setFu((f) => ({ ...f, purpose: v }))}
                />
              </div>
            )}
          </>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose} disabled={next.isPending}>
          Skip
        </Button>
        <Button type="button" variant="brand" onClick={save} disabled={!picked || next.isPending}>
          {next.isPending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </>
  );
}
