/**
 * Sends: every bulk Email, SMS and WhatsApp, running or finished, newest first.
 * Opening one shows its progress, the message as written and who got it.
 */
import { Mail, Send } from "lucide-react";
import { useMemo, useState } from "react";
import { VariableText } from "@/components/email/variable-text";
import { Segmented } from "@/components/segmented";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { CHANNEL_ICON } from "@/hooks/use-lead-message-actions";
import { useEmailSendHistory, useMessageSendHistory } from "@/hooks/use-sends";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/leads-format";
import { openBatchProgress, openEmailBatch, sendCounts, startedBy } from "@/lib/messages";
import type { EmailBatch } from "@/types/email";
import type { MessageBatch, MessageChannel } from "@/types/messages";

type ChannelFilter = "all" | "email" | MessageChannel;

type Row = { kind: "email"; batch: EmailBatch } | { kind: "message"; batch: MessageBatch };

const time = (iso: string) => new Date(iso).getTime();

function firstLine(text: string) {
  return text.split("\n").find((l) => l.trim() !== "")?.trim() ?? "";
}

function SendRow({ row }: { row: Row }) {
  if (row.kind === "email") {
    const b = row.batch;
    const c = b.counts;
    return (
      <button
        type="button"
        onClick={() => openEmailBatch(b.id)}
        className="hover:bg-accent/60 flex w-full items-start gap-3 px-4 py-3 text-left transition-colors"
      >
        <span className="text-muted-foreground mt-0.5 [&_svg]:size-4" aria-label="Email" title="Email">
          <Mail />
        </span>
        <div className="min-w-0 flex-1">
          <VariableText text={b.subject || "(no subject)"} className="block truncate text-sm font-medium" />
          <p className="text-muted-foreground truncate text-xs">
            By {b.created_by_name ?? "someone"} · {formatDateTime(b.created_at)}
          </p>
          <p className="text-muted-foreground text-xs tabular-nums">
            {sendCounts([
              [c.sent, "sent"],
              [c.failed, "failed"],
              [c.not_sent, "not sent"],
              [b.skipped.length, "skipped"],
              [c.queued, "waiting"],
              [c.typed_in, "typed in"],
            ])}
          </p>
        </div>
        <Badge variant={b.status === "sending" ? "warning" : "brand"} className="shrink-0">
          {b.status_display}
        </Badge>
      </button>
    );
  }
  const b = row.batch;
  const c = b.counts;
  return (
    <button
      type="button"
      onClick={() => openBatchProgress(b.id)}
      className="hover:bg-accent/60 flex w-full items-start gap-3 px-4 py-3 text-left transition-colors"
    >
      <span className="text-muted-foreground mt-0.5 [&_svg]:size-4" aria-label={b.channel_display} title={b.channel_display}>
        {CHANNEL_ICON[b.channel]}
      </span>
      <div className="min-w-0 flex-1">
        <VariableText text={firstLine(b.text) || "(no text)"} className="block truncate text-sm font-medium" />
        <p className="text-muted-foreground truncate text-xs">
          {b.channel_display} · By {startedBy(b)} · {formatDateTime(b.created_at)}
        </p>
        <p className="text-muted-foreground text-xs tabular-nums">
          {sendCounts([
            [c.sent, "sent"],
            [c.failed, "failed"],
            [c.cancelled, "cancelled"],
            [b.skipped?.length ?? 0, "skipped"],
            [c.queued + c.sending, "waiting"],
          ])}
        </p>
      </div>
      <Badge
        variant={b.status === "running" ? "warning" : b.status === "done" ? "brand" : "secondary"}
        className="shrink-0"
      >
        {b.status_display}
      </Badge>
    </button>
  );
}

export default function SendsPage() {
  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [mine, setMine] = useState(false);
  const [reminders, setReminders] = useState(false);

  // Payment reminders are SMS / WhatsApp only: with them on, emails are left out.
  const showEmail = (channel === "all" || channel === "email") && !reminders;
  const showMessages = channel !== "email";
  const emailsQ = useEmailSendHistory(mine ? { mine: true } : {}, showEmail);
  const messagesQ = useMessageSendHistory(
    {
      ...(mine ? { mine: true } : {}),
      ...(channel === "sms" || channel === "whatsapp" ? { channel } : {}),
      ...(reminders ? { source: "reminder" as const } : {}),
    },
    showMessages,
  );

  const sources = useMemo(() => {
    const list: { rows: Row[]; hasMore: boolean }[] = [];
    if (showEmail) {
      list.push({
        rows: (emailsQ.data?.pages ?? []).flatMap((p) => p.results.map((batch) => ({ kind: "email" as const, batch }))),
        hasMore: !!emailsQ.hasNextPage,
      });
    }
    if (showMessages) {
      list.push({
        rows: (messagesQ.data?.pages ?? []).flatMap((p) =>
          p.results.map((batch) => ({ kind: "message" as const, batch })),
        ),
        hasMore: !!messagesQ.hasNextPage,
      });
    }
    return list;
  }, [showEmail, showMessages, emailsQ.data, emailsQ.hasNextPage, messagesQ.data, messagesQ.hasNextPage]);

  // Merged newest first. A list with more pages can still hold sends older than its
  // last loaded one, so nothing older than that is shown until it is loaded.
  const rows = useMemo(() => {
    const cut = Math.max(
      -Infinity,
      ...sources
        .filter((s) => s.hasMore && s.rows.length > 0)
        .map((s) => time(s.rows[s.rows.length - 1].batch.created_at)),
    );
    return sources
      .flatMap((s) => s.rows)
      .filter((r) => time(r.batch.created_at) >= cut)
      .sort((a, b) => time(b.batch.created_at) - time(a.batch.created_at));
  }, [sources]);

  const queries = [showEmail ? emailsQ : null, showMessages ? messagesQ : null].filter((q) => q != null);
  const loading = queries.some((q) => q.isLoading);
  const failed = queries.find((q) => q.isError);
  const hasMore = queries.some((q) => q.hasNextPage);
  const loadingMore = queries.some((q) => q.isFetchingNextPage);

  function loadMore() {
    for (const q of queries) if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Sends</h1>
        <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
          Every bulk email, SMS and WhatsApp, with who got it and who didn't.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Segmented
          label="Channel"
          value={channel}
          onChange={setChannel}
          options={[
            { value: "all", label: "All" },
            { value: "email", label: "Email" },
            { value: "sms", label: "SMS" },
            { value: "whatsapp", label: "WhatsApp" },
          ]}
        />
        <div className="flex items-center gap-2">
          <Switch id="sends-mine" checked={mine} onCheckedChange={setMine} />
          <Label htmlFor="sends-mine" className="font-normal">
            Mine only
          </Label>
        </div>
        <div className="flex items-center gap-2" title={channel === "email" ? "Payment reminders are SMS and WhatsApp" : undefined}>
          <Switch
            id="sends-reminders"
            checked={reminders && channel !== "email"}
            onCheckedChange={setReminders}
            disabled={channel === "email"}
          />
          <Label htmlFor="sends-reminders" className="font-normal">
            Payment reminders
          </Label>
        </div>
      </div>

      {failed ? (
        <ErrorState
          description={apiErrorMessage(failed.error, "Couldn't load the sends.")}
          onRetry={() => queries.forEach((q) => void q.refetch())}
        />
      ) : loading ? (
        <Card className="space-y-3 p-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </Card>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Send />}
          title={reminders ? "No payment reminders sent yet" : mine ? "You haven't sent any yet" : "No sends yet"}
          description="Bulk sends from the lead and student lists show here, with who got them."
        />
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <ul className="divide-y">
            {rows.map((r) => (
              <li key={`${r.kind}-${r.batch.id}`}>
                <SendRow row={r} />
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!loading && !failed && hasMore && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={loadMore} loading={loadingMore} disabled={loadingMore}>
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}
