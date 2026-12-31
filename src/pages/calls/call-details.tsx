import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { saveBlob } from "@/lib/download";
import { formatPhone } from "@/lib/leads-format";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import { leadsService } from "@/services/leads.service";
import type { ApiCall } from "@/types/calls-api";
import { directionLabel, formatCallDate } from "./call-format";

const recordingExtensions: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};

export function CallLeadLink({ call }: { call: ApiCall }) {
  return (
    <Link to={`/leads/${call.lead}`} onClick={(event) => event.stopPropagation()} className="font-semibold hover:underline">
      {call.lead_name || call.lead_reference_number || "—"}
    </Link>
  );
}

export function RecordingLink({ call }: { call: ApiCall }) {
  if (!call.recording_url && !call.recording) return null;
  const path = `/api/leads/${call.lead}/calls/${call.id}/recording/`;
  async function downloadRecording() {
    try {
      const audio = await leadsService.callRecordingAudio(call.lead, call.id);
      const extension = recordingExtensions[audio.type.split(";")[0]];
      saveBlob(audio, `call-${call.id}${extension ? `.${extension}` : ""}`);
    } catch {
      toast.error("Could not download the recording.");
    }
  }
  return (
    <div className="flex items-center gap-2">
      {call.recording_url && (
        <a href={call.recording_url} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}
          className="font-medium underline underline-offset-2">Open recording</a>
      )}
      {call.recording && (
        <div onClick={(event) => event.stopPropagation()}>
          <CallRecordingPlayer leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} />
        </div>
      )}
      {call.recording && !call.recording_url && (
        <a href={path} className="font-medium underline underline-offset-2" onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void downloadRecording();
        }}>Download recording</a>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="whitespace-pre-wrap break-words">{children || "—"}</dd>
    </div>
  );
}

export function CallDetails({
  call,
  onClose,
  restoreFocus,
}: {
  call: ApiCall | null;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  return (
    <Sheet open={call !== null} onOpenChange={(open) => {
      if (!open) onClose();
    }}>
      <SheetContent onCloseAutoFocus={(event) => {
        event.preventDefault();
        restoreFocus();
      }}>
        <SheetHeader>
          <SheetTitle>Call details</SheetTitle>
          <SheetDescription>Call log and follow-up</SheetDescription>
        </SheetHeader>
        <SheetBody>
          {call && (
            <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-3">
              <Field label="When">{formatCallDate(call.call_timestamp)}</Field>
              <Field label="Direction">{directionLabel[call.direction]}</Field>
              <Field label="Lead">
                <CallLeadLink call={call} /> {call.lead_reference_number}
              </Field>
              <Field label="Phone">{call.phone_number && formatPhone(call.phone_number)}</Field>
              <Field label="Caller">{call.caller}</Field>
              <Field label="Logged by">{call.created_by_name}</Field>
              <Field label="Duration">{call.duration_formatted}</Field>
              <Field label="Outcome">{call.outcome}</Field>
              <Field label="Notes">{call.notes}</Field>
              <Field label="Next action">{call.next_action}</Field>
              <Field label="Next follow-up">
                {call.next_followup_at && formatCallDate(call.next_followup_at)}
              </Field>
              <Field label="Recording">
                {(call.recording_url || call.recording) && <RecordingLink call={call} />}
              </Field>
            </dl>
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}
