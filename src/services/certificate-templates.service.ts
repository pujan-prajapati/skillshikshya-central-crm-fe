import axios from "axios";
import { api } from "@/lib/api";
import type { Paginated } from "@/types";
import type {
  CertificateTemplate,
  CertificateTemplateForm,
  CertificateTemplateListParams,
  CertificateTemplatePreview,
  CertificateTemplateToken,
} from "@/types/certificates";

/** Certificate designs made in the CRM (Settings › Certificate templates). */
export const certificateTemplatesService = {
  async list(params: CertificateTemplateListParams = {}) {
    const { data } = await api.get<Paginated<CertificateTemplate>>("/certificate-templates/", { params });
    return data;
  },

  async get(id: number) {
    const { data } = await api.get<CertificateTemplate>(`/certificate-templates/${id}/`);
    return data;
  },

  async create(form: CertificateTemplateForm) {
    const { data } = await api.post<CertificateTemplate>("/certificate-templates/", form);
    return data;
  },

  async update(id: number, form: Partial<CertificateTemplateForm>) {
    const { data } = await api.patch<CertificateTemplate>(`/certificate-templates/${id}/`, form);
    return data;
  },

  /** Only one no certificate uses; the server says so otherwise. */
  async remove(id: number) {
    await api.delete(`/certificate-templates/${id}/`);
  },

  async tokens() {
    const { data } = await api.get<CertificateTemplateToken[]>("/certificate-templates/tokens/");
    return data;
  },

  /** The HTML filled with made-up student values and the real organisation and signer. */
  async preview(html: string) {
    const { data } = await api.post<CertificateTemplatePreview>("/certificate-templates/preview/", { html });
    return data;
  },

  /** The same, as the PDF students get; opened in a new tab (opened first, so the browser doesn't block it). */
  async openPreviewPdf(html: string) {
    const tab = window.open("", "_blank");
    try {
      const { data } = await api.post<Blob>(
        "/certificate-templates/preview/",
        { html },
        { params: { as: "pdf" }, responseType: "blob" },
      );
      const url = URL.createObjectURL(data);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      tab?.close();
      // A refused PDF comes back as a Blob; read it so the message can be shown.
      if (axios.isAxiosError(e) && e.response?.data instanceof Blob) {
        const text = await e.response.data.text();
        try {
          e.response.data = JSON.parse(text);
        } catch {
          e.response.data = text;
        }
      }
      throw e;
    }
  },
};
