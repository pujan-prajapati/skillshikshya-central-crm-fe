import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { formatDuration, hasExtra, openBatchProgress, showSkipped, targetCount } from "@/lib/messages";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { messagesService } from "@/services/messages.service";
import {
  CHANNEL_LABEL,
  type BulkMessageBody,
  type MessageBatchListParams,
  type MessageChannel,
  type MessageListParams,
  type MessageTemplateBody,
  type SendMessageBody,
} from "@/types/messages";

/** Which channels are set up and allowed. Asked once per sign-in. */
export function useMessageChannels() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["messages", "channels", user?.id],
    queryFn: messagesService.channels,
    enabled: user != null,
    staleTime: 30 * 60_000,
  });
}

/** The channels this user can send on now: set up on the server and allowed. */
export function useSendableChannels(): MessageChannel[] {
  const { data } = useMessageChannels();
  if (!data) return [];
  return (["sms", "whatsapp"] as const).filter((c) => data[c].ready && data[c].can_send);
}

export function useSendMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leadId, ...body }: SendMessageBody & { leadId: number }) => messagesService.send(leadId, body),
    onSuccess: (msg, v) => {
      toast.success(`${CHANNEL_LABEL[v.channel]} on its way`, { description: `To ${msg.to_phone}` });
      const refresh = () => {
        void qc.invalidateQueries({ queryKey: ["lead", "timeline", v.leadId] });
        void qc.invalidateQueries({ queryKey: ["messages", "list"] });
      };
      if (v.template != null) void qc.invalidateQueries({ queryKey: ["message-templates"] });
      refresh();
      // It goes a second or two after the reply: look again for the result.
      window.setTimeout(refresh, 3500);
    },
  });
}

/** Who a bulk message would reach, as it is written (debounced). */
export function useBulkMessageCheck(
  body: Omit<BulkMessageBody, "dry_run">,
  enabled = true,
) {
  const debounced = useDebouncedValue(JSON.stringify(body), 500);
  const parsed = JSON.parse(debounced) as Omit<BulkMessageBody, "dry_run">;
  return useQuery({
    queryKey: ["messages", "bulk-check", debounced],
    queryFn: () => messagesService.checkBulk(parsed),
    placeholderData: keepPreviousData,
    enabled: enabled && (targetCount(parsed) > 0 || hasExtra(parsed.extra_numbers)),
    retry: false,
  });
}

export function useSendBulkMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Omit<BulkMessageBody, "dry_run">) => messagesService.sendBulk(body),
    onSuccess: (data, v) => {
      const label = CHANNEL_LABEL[v.channel];
      const skipped = data.skipped.length;
      toast.success(
        `Sending ${label} to ${data.queued} ${data.queued === 1 ? "person" : "people"}, ${formatDuration(
          data.estimated_seconds,
        ).toLowerCase()}.${skipped ? ` ${skipped} skipped` : ""}`,
        {
          duration: 10_000,
          action: { label: "See progress", onClick: () => openBatchProgress(data.batch.id) },
          cancel: skipped
            ? { label: "See who", onClick: () => showSkipped(`Left out of the ${label}`, data.skipped) }
            : undefined,
        },
      );
      void qc.invalidateQueries({ queryKey: ["messages"] });
      void qc.invalidateQueries({ queryKey: ["lead", "timeline"] });
      if (v.template != null) void qc.invalidateQueries({ queryKey: ["message-templates"] });
    },
  });
}

export function useMessages(params: MessageListParams, enabled = true) {
  return useQuery({
    queryKey: ["messages", "list", params],
    queryFn: () => messagesService.list(params),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useMessageBatches(params: MessageBatchListParams, options?: { enabled?: boolean; poll?: number }) {
  return useQuery({
    queryKey: ["messages", "batches", params],
    queryFn: () => messagesService.batches(params),
    enabled: options?.enabled ?? true,
    refetchInterval: options?.poll,
  });
}

/** A bulk send's progress, asked again every 10 seconds while it runs. */
export function useMessageBatch(id: number | null) {
  return useQuery({
    queryKey: ["messages", "batch", id],
    queryFn: () => messagesService.batch(id as number),
    enabled: id != null,
    refetchInterval: (q) => (q.state.data?.status === "running" ? 10_000 : false),
  });
}

export function useCancelMessageBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => messagesService.cancelBatch(id),
    onSuccess: (data) => {
      toast.success(
        data.cancelled
          ? `Stopped. ${data.cancelled} ${data.cancelled === 1 ? "person won't" : "people won't"} get it.`
          : "Stopped",
      );
      qc.setQueryData(["messages", "batch", data.batch.id], data.batch);
      void qc.invalidateQueries({ queryKey: ["messages"] });
    },
  });
}

/** Saved SMS / WhatsApp texts, most used first. With a channel, also those for both. */
export function useMessageTemplates(params: { channel?: MessageChannel; search?: string } = {}, enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["message-templates", params],
    queryFn: () => messagesService.templates(params),
    enabled: enabled && user != null,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

/** Add (no id) or change a saved text. Field errors are left to the caller. */
export function useSaveMessageTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: Partial<MessageTemplateBody> & { id?: number }) =>
      id != null
        ? messagesService.updateTemplate(id, body)
        : messagesService.createTemplate(body as MessageTemplateBody),
    onSuccess: (_, v) => {
      toast.success(v.id != null ? "Saved text changed" : "Text saved");
      void qc.invalidateQueries({ queryKey: ["message-templates"] });
    },
  });
}

export function useDeleteMessageTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => messagesService.removeTemplate(id),
    onSuccess: () => {
      toast.success("Saved text deleted");
      void qc.invalidateQueries({ queryKey: ["message-templates"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the saved text")),
  });
}
