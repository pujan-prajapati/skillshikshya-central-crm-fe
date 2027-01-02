import { MessageSquare } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BulkEmailButton } from "@/components/bulk-email-button";
import { BulkMessageButtons } from "@/components/messages/message-buttons";
import { BulkBar, TickAllBox, TickBox } from "@/components/bulk-select";
import { CertificateActions } from "@/components/certificate-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useCertificates, useChatNoticeOptions } from "@/hooks/use-certificates";
import { useSendableChannels } from "@/hooks/use-messages";
import { useTicks } from "@/hooks/use-ticks";
import { formatDate } from "@/lib/leads-format";
import type { Certificate } from "@/types/certificates";
import { ChatNoticesDialog } from "../certificates/chat-notices-dialog";

/** Certificates given in the batch, newest first. Ticked rows can be emailed together. */
export function BatchCertificatesPanel({ batchId, canSend }: { batchId: number; canSend: boolean }) {
  const { data, isLoading } = useCertificates({ course_batch: batchId });
  const rows = useMemo(() => data?.results ?? [], [data]);
  const canMessage = useSendableChannels().length > 0;
  const canEmail = useRole().can("email.send") || canMessage;
  // Ticked by certificate; the email goes to each one's enrollment.
  const ticks = useTicks<number>(batchId);
  const picked = useMemo(() => {
    const byId = new Map(rows.map((c) => [c.id, c]));
    return ticks.ids.flatMap((id) => {
      const c = byId.get(id);
      return c ? [c] : [];
    });
  }, [rows, ticks.ids]);
  const enrollments = useMemo(() => [...new Set(picked.map((c) => c.enrollment))], [picked]);
  const people = useMemo(() => picked.map((c) => ({ id: c.lead, name: c.student_name })), [picked]);
  const notices = useChatNoticeOptions().data;
  const canChooseNotices = !!notices?.can_choose;
  const [noticing, setNoticing] = useState<Certificate | null>(null);

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </div>
    );
  }
  if (rows.length === 0) return <p className="text-muted-foreground py-3 text-sm">No certificates.</p>;

  return (
    <div>
      {canEmail && (
        <label className="text-muted-foreground flex w-fit cursor-pointer items-center gap-2 pb-1 text-xs">
          <TickAllBox ticks={ticks} ids={rows.map((c) => c.id)} label="Tick every certificate" />
          Tick all
        </label>
      )}
      <ul className="divide-border divide-y">
        {rows.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex min-w-0 items-center gap-3">
              {canEmail && <TickBox ticks={ticks} id={c.id} label={`Tick ${c.student_name}`} />}
              <div className="min-w-0">
                <Link to={`/enrollments/${c.enrollment}`} className="font-medium hover:underline">
                  {c.student_name}
                </Link>
                <p className="text-muted-foreground text-xs">
                  <span className="font-mono">{c.number}</span>
                  {c.shift_name ? ` · ${c.shift_name}` : ""} · {formatDate(c.completed_on)} ·{" "}
                  {c.template_name ?? "Built-in"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {c.cancelled_at && <Badge variant="outline">Cancelled</Badge>}
              <CertificateActions certificate={c} canSend={canSend} />
              {canChooseNotices && !c.cancelled_at && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-muted-foreground size-8"
                  onClick={() => setNoticing(c)}
                  title="Google Chat notices"
                  aria-label="Google Chat notices"
                >
                  <MessageSquare />
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {notices && canChooseNotices && (
        <ChatNoticesDialog certificate={noticing} options={notices} onClose={() => setNoticing(null)} />
      )}
      {canEmail && (
        <BulkBar ticks={ticks}>
          <BulkEmailButton target="enrollments" ids={enrollments} people={people} onSent={ticks.clear} />
          <BulkMessageButtons target="enrollments" ids={enrollments} onSent={ticks.clear} />
        </BulkBar>
      )}
    </div>
  );
}
