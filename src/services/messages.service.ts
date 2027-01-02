import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  BulkMessageBody,
  BulkMessageCheck,
  BulkMessageResult,
  Message,
  MessageBatch,
  MessageBatchListParams,
  MessageChannels,
  MessageChannel,
  MessageListParams,
  MessageTemplate,
  MessageTemplateBody,
  SendMessageBody,
} from "@/types/messages";

/** SMS and WhatsApp: the CRM sends them; the browser never talks to the providers. */
export const messagesService = {
  async channels() {
    const { data } = await api.get<MessageChannels>("/messages/channels/");
    return data;
  },

  /** One message to one lead; it goes a second or two after the reply. */
  async send(leadId: number, body: SendMessageBody) {
    const { data } = await api.post<Message>(`/leads/${leadId}/send-message/`, body);
    return data;
  },

  async checkBulk(body: Omit<BulkMessageBody, "dry_run">) {
    const { data } = await api.post<BulkMessageCheck>("/leads/bulk-message/", { ...body, dry_run: true });
    return data;
  },

  async sendBulk(body: Omit<BulkMessageBody, "dry_run">) {
    const { data } = await api.post<BulkMessageResult>("/leads/bulk-message/", body);
    return data;
  },

  async list(params: MessageListParams) {
    const { data } = await api.get<Paginated<Message>>("/messages/", { params });
    return data;
  },

  async batches(params: MessageBatchListParams) {
    const { data } = await api.get<Paginated<MessageBatch>>("/message-batches/", { params });
    return data;
  },

  async batch(id: number) {
    const { data } = await api.get<MessageBatch>(`/message-batches/${id}/`);
    return data;
  },

  async cancelBatch(id: number) {
    const { data } = await api.post<{ cancelled: number; batch: MessageBatch }>(`/message-batches/${id}/cancel/`);
    return data;
  },

  /** Saved texts, most used first; `channel` also returns those for both. No pages. */
  async templates(params: { channel?: MessageChannel; search?: string } = {}) {
    const { data } = await api.get<MessageTemplate[]>("/message-templates/", { params });
    return data;
  },

  async createTemplate(body: MessageTemplateBody) {
    const { data } = await api.post<MessageTemplate>("/message-templates/", body);
    return data;
  },

  async updateTemplate(id: number, body: Partial<MessageTemplateBody>) {
    const { data } = await api.patch<MessageTemplate>(`/message-templates/${id}/`, body);
    return data;
  },

  async removeTemplate(id: number) {
    await api.delete(`/message-templates/${id}/`);
  },
};
