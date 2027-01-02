import { useInfiniteQuery } from "@tanstack/react-query";
import { emailService } from "@/services/email.service";
import { messagesService } from "@/services/messages.service";
import type { Paginated } from "@/types";
import type { EmailBatchListParams } from "@/types/email";
import type { MessageBatchListParams } from "@/types/messages";

const PAGE_SIZE = 20;

function nextPage<T>(last: Paginated<T>, pages: Paginated<T>[]) {
  return last.next ? pages.length + 1 : undefined;
}

/** Past bulk emails, newest first, page by page. */
export function useEmailSendHistory(params: Omit<EmailBatchListParams, "page" | "page_size">, enabled = true) {
  return useInfiniteQuery({
    queryKey: ["emails", "batches", "history", params],
    queryFn: ({ pageParam }) => emailService.batches({ ...params, page: pageParam, page_size: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    enabled,
  });
}

/** Past SMS / WhatsApp sends, newest first, page by page. Running ones are asked again every 30 s. */
export function useMessageSendHistory(params: Omit<MessageBatchListParams, "page" | "page_size">, enabled = true) {
  return useInfiniteQuery({
    queryKey: ["messages", "batches", "history", params],
    queryFn: ({ pageParam }) => messagesService.batches({ ...params, page: pageParam, page_size: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: nextPage,
    enabled,
    refetchInterval: (q) =>
      q.state.data?.pages.some((p) => p.results.some((b) => b.status === "running")) ? 30_000 : false,
  });
}
