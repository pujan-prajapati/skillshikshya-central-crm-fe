import { Eye, FileDown, Maximize2, MoreHorizontal, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  CertificateFrame,
  PDF_PAGE_HINT,
  TemplatePreviewDialog,
  UnknownTokensWarning,
} from "@/components/certificate-template-preview";
import { ErrorState } from "@/components/states/error-state";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiCombobox } from "@/components/ui/multi-combobox";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  useCertificateTemplatePreview,
  useCertificateTemplateRights,
  useCertificateTemplates,
  useCertificateTemplateTokens,
  useDeleteCertificateTemplate,
  useOpenTemplatePdf,
  useSaveCertificateTemplate,
  useSetCertificateTemplateActive,
} from "@/hooks/use-certificate-templates";
import { useCourses } from "@/hooks/use-courses";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDate } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import type { CertificateTemplate, CertificateTemplateForm } from "@/types/certificates";

const EMPTY: CertificateTemplateForm = { name: "", html: "", courses: [], is_default: false, is_active: true };

/** A monospace HTML editor with line numbers; the gutter scrolls with the text. */
function HtmlEditor({
  value,
  onChange,
  textareaRef,
  readOnly,
  invalid,
}: {
  value: string;
  onChange: (v: string) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  readOnly?: boolean;
  invalid?: boolean;
}) {
  const gutter = useRef<HTMLDivElement>(null);
  const lines = useMemo(() => Math.max(1, value.split("\n").length), [value]);
  return (
    <div
      className={cn(
        "bg-background flex min-h-0 flex-1 overflow-hidden rounded-md border font-mono text-xs leading-5",
        invalid && "border-destructive",
      )}
    >
      <div
        ref={gutter}
        aria-hidden
        className="bg-muted/50 text-muted-foreground shrink-0 overflow-hidden border-r px-2 py-2 text-right select-none"
      >
        {Array.from({ length: lines }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <textarea
        ref={textareaRef}
        id="template-html"
        value={value}
        readOnly={readOnly}
        spellCheck={false}
        wrap="off"
        aria-invalid={invalid}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
        }}
        placeholder="<html>…{{full_name}}…</html>"
        className="min-h-0 flex-1 resize-none bg-transparent px-3 py-2 outline-none"
      />
    </div>
  );
}

/** The {{tokens}} a template can use; a click puts one at the cursor. */
function TokensPanel({ onInsert, disabled }: { onInsert: (token: string) => void; disabled?: boolean }) {
  const tokens = useCertificateTemplateTokens();
  return (
    <div className="flex min-h-0 flex-col rounded-md border">
      <p className="border-b px-3 py-2 text-xs font-semibold">Tokens</p>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5">
        {tokens.isLoading &&
          Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-6 w-full" />)}
        {(tokens.data ?? []).map((t) => (
          <Tooltip key={t.token}>
            <TooltipTrigger asChild>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onInsert(t.token)}
                className="hover:bg-accent block w-full cursor-pointer truncate rounded px-2 py-1 text-left font-mono text-xs disabled:cursor-default disabled:opacity-60"
              >
                {t.token}
              </button>
            </TooltipTrigger>
            <TooltipContent side="left">{t.help}</TooltipContent>
          </Tooltip>
        ))}
      </div>
    </div>
  );
}

/** Make or change a template: name, courses, Default, Active and the HTML, with a live preview beside it. */
function TemplateEditor({
  template,
  open,
  onClose,
}: {
  /** null with open = a new one. */
  template: CertificateTemplate | null;
  open: boolean;
  onClose: () => void;
}) {
  const { canAdd, canChange, canPreview } = useCertificateTemplateRights();
  const editable = template ? canChange : canAdd;
  const [form, setForm] = useState<CertificateTemplateForm>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [courseSearch, setCourseSearch] = useState("");
  const [courseLabels, setCourseLabels] = useState<Record<string, string>>({});
  const editor = useRef<HTMLTextAreaElement>(null);
  const save = useSaveCertificateTemplate();
  const pdf = useOpenTemplatePdf();
  const [fullPreview, setFullPreview] = useState(false);
  const courses = useCourses(1, 100, courseSearch);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setCourseSearch("");
    if (template) {
      setForm({
        name: template.name,
        html: template.html,
        courses: template.courses,
        is_default: template.is_default,
        is_active: template.is_active,
      });
      setCourseLabels(Object.fromEntries(template.courses.map((id, i) => [String(id), template.course_names[i] ?? ""])));
    } else {
      setForm(EMPTY);
      setCourseLabels({});
    }
  }, [open, template]);

  // About 800 ms after typing stops; never on every key.
  const html = useDebouncedValue(form.html, 800);
  const preview = useCertificateTemplatePreview(open && canPreview ? html : null);
  const unknown = canPreview && preview.data ? preview.data.unknown_tokens : (template?.unknown_tokens ?? []);

  const courseOptions = (courses.data?.results ?? []).map((c) => ({ value: String(c.id), label: c.name }));
  const set = <K extends keyof CertificateTemplateForm>(key: K, value: CertificateTemplateForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  };

  function insertToken(token: string) {
    const el = editor.current;
    const start = el?.selectionStart ?? form.html.length;
    const end = el?.selectionEnd ?? start;
    set("html", form.html.slice(0, start) + token + form.html.slice(end));
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  function submit() {
    save.mutate(
      { id: template?.id, form: { ...form, name: form.name.trim() } },
      {
        onSuccess: onClose,
        onError: (e) => {
          const fields = fieldErrorsOf(e);
          setErrors(fields);
          if (!Object.keys(fields).some((k) => k in EMPTY)) toast.error(apiErrorMessage(e, "Could not save the template"));
        },
      },
    );
  }

  const ready = form.name.trim() !== "" && form.html.trim() !== "";
  const used = template?.certificates_count ?? 0;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[90dvh] flex-col gap-3 overflow-hidden sm:max-w-[min(96vw,1440px)]">
        <DialogHeader>
          <DialogTitle>{template ? `Edit ${template.name}` : "New certificate template"}</DialogTitle>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:overflow-hidden">
          {/* Form and editor */}
          <div className="flex min-h-0 flex-col gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="template-name" required>
                  Name
                </Label>
                <Input
                  id="template-name"
                  value={form.name}
                  maxLength={120}
                  disabled={!editable}
                  aria-invalid={!!errors.name}
                  onChange={(e) => set("name", e.target.value)}
                />
                {errors.name && <p className="text-destructive text-xs">{errors.name}</p>}
              </div>
              <div className="grid gap-1.5">
                <Label>Courses</Label>
                <MultiCombobox
                  values={form.courses.map(String)}
                  onChange={(ids) => {
                    const labels = { ...courseLabels };
                    for (const o of courseOptions) if (ids.includes(o.value)) labels[o.value] = o.label;
                    setCourseLabels(labels);
                    set("courses", ids.map(Number));
                  }}
                  options={courseOptions}
                  placeholder={form.is_default ? "All courses (default)" : "Pick courses"}
                  searchPlaceholder="Search courses…"
                  emptyText="No courses found."
                  onSearchChange={setCourseSearch}
                  loading={courses.isFetching}
                  selectedLabels={courseLabels}
                  disabled={!editable}
                />
                {errors.courses && <p className="text-destructive text-xs">{errors.courses}</p>}
              </div>
            </div>
            <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={form.is_default}
                  disabled={!editable}
                  onCheckedChange={(on) => setForm((f) => ({ ...f, is_default: on, is_active: on ? true : f.is_active }))}
                />
                Default
                <span className="text-muted-foreground text-xs">for every course with no linked template</span>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={form.is_active}
                  disabled={!editable || form.is_default}
                  onCheckedChange={(on) => set("is_active", on)}
                />
                Active
                {form.is_default && <span className="text-muted-foreground text-xs">the default stays on</span>}
              </label>
              {(errors.is_default || errors.is_active) && (
                <p className="text-destructive w-full text-xs">{errors.is_default || errors.is_active}</p>
              )}
            </div>

            <div className="grid min-h-[18rem] flex-1 grid-cols-[minmax(0,1fr)_12rem] gap-2">
              <div className="flex min-h-0 flex-col gap-1.5">
                <Label htmlFor="template-html" required>
                  HTML
                </Label>
                <HtmlEditor
                  value={form.html}
                  onChange={(v) => set("html", v)}
                  textareaRef={editor}
                  readOnly={!editable}
                  invalid={!!errors.html}
                />
              </div>
              <TokensPanel onInsert={insertToken} disabled={!editable} />
            </div>
            {errors.html && <p className="text-destructive text-xs">{errors.html}</p>}
            <UnknownTokensWarning tokens={unknown} />
            <p className="text-muted-foreground text-xs">
              {used > 0 && (
                <>
                  Changes apply to the {used} {used === 1 ? "certificate" : "certificates"} already given with this
                  template.{" "}
                </>
              )}
              Images only show in the PDF from public https:// links or data: images: upload the logo or background
              and paste its public link.
            </p>
          </div>

          {/* Live preview */}
          {canPreview && (
            <div className="flex min-h-0 flex-col gap-2">
              <div className="flex items-center justify-between">
                <Label>Preview</Label>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!html.trim()}
                    onClick={() => setFullPreview(true)}
                  >
                    <Maximize2 /> Full screen
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!form.html.trim()}
                    loading={pdf.isPending}
                    onClick={() => pdf.mutate(form.html)}
                  >
                    <FileDown /> PDF
                  </Button>
                </div>
              </div>
              <CertificateFrame
                html={html.trim() ? preview.data?.html : undefined}
                loading={preview.isFetching}
                error={preview.isError ? apiErrorMessage(preview.error, "Could not preview the template") : undefined}
                className="min-h-[16rem] flex-1"
              />
              <p className="text-muted-foreground text-xs">
                Made-up student values (Aarati Sharma, FSM260001); the organisation, signer, signature and stamp are
                the real ones. The PDF is what students get and can look a little different. {PDF_PAGE_HINT}
              </p>
              {/* The debounced HTML, so the full-screen view reuses the preview already fetched. */}
              <TemplatePreviewDialog
                name={form.name.trim() || "New template"}
                html={html}
                open={fullPreview}
                onClose={() => setFullPreview(false)}
                startFull
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {editable ? "Cancel" : "Close"}
          </Button>
          {editable && (
            <Button variant="brand" disabled={!ready} loading={save.isPending} onClick={submit}>
              {template ? "Save" : "Add template"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Settings › Certificate templates: certificate designs made in the CRM. */
export function CertificateTemplatesSettingsPanel() {
  const { canAdd, canChange, canDelete, canPreview } = useCertificateTemplateRights();
  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim());
  const list = useCertificateTemplates({ search: q || undefined });
  const rows = list.data?.results ?? [];

  const [editing, setEditing] = useState<CertificateTemplate | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewing, setPreviewing] = useState<CertificateTemplate | null>(null);
  const [deleting, setDeleting] = useState<CertificateTemplate | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const del = useDeleteCertificateTemplate();
  const setActive = useSetCertificateTemplateActive();

  const openEditor = (t: CertificateTemplate | null) => {
    setEditing(t);
    setEditorOpen(true);
  };
  const closeDelete = () => {
    setDeleting(null);
    setDeleteError("");
  };

  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="text-base">Certificate templates</CardTitle>
          <p className="text-muted-foreground mt-1 text-sm">
            A certificate uses the template picked when giving it, else the course&apos;s, else the default, else the
            built-in design.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative w-56">
            <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
            <Input
              placeholder="Search name"
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          {canAdd && (
            <Button variant="outline" size="sm" onClick={() => openEditor(null)}>
              <Plus /> New
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {list.isError ? (
          <ErrorState onRetry={() => void list.refetch()} />
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Name</TableHead>
                  <TableHead>Courses</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Used by</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.isLoading &&
                  Array.from({ length: 3 }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={6} className="px-6">
                        <Skeleton className="h-6 w-full" />
                      </TableCell>
                    </TableRow>
                  ))}
                {!list.isLoading && rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground py-12 text-center text-sm">
                      {q ? "No templates match." : "No templates yet. Certificates use the built-in design."}
                    </TableCell>
                  </TableRow>
                )}
                {rows.map((t) => (
                  <TableRow key={t.id} className={cn(!t.is_active && "opacity-70")}>
                    <TableCell className="pl-6 font-medium">{t.name}</TableCell>
                    <TableCell>
                      <div className="flex max-w-80 flex-wrap gap-1">
                        {t.is_default && <Badge variant="outline">All courses (default)</Badge>}
                        {t.course_names.map((c) => (
                          <Badge key={c} variant="secondary">
                            {c}
                          </Badge>
                        ))}
                        {!t.is_default && t.course_names.length === 0 && (
                          <span className="text-muted-foreground text-sm">—</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={t.is_active ? "brand" : "secondary"}>{t.is_active ? "Active" : "Off"}</Badge>
                        {t.is_default && <Badge variant="warning">Default</Badge>}
                        {t.unknown_tokens.length > 0 && (
                          <Badge variant="warning" title={t.unknown_tokens.join(", ")}>
                            Unknown tokens
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{t.certificates_count}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDate(t.updated_at)}
                      {t.updated_by_name && <p className="text-muted-foreground text-xs">{t.updated_by_name}</p>}
                    </TableCell>
                    <TableCell>
                      {(canChange || canPreview || canDelete) && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="rounded-full" aria-label="Template actions">
                              <MoreHorizontal />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canChange && (
                              <DropdownMenuItem onSelect={() => openEditor(t)}>
                                <Pencil className="size-4" /> Edit
                              </DropdownMenuItem>
                            )}
                            {canPreview && (
                              <DropdownMenuItem onSelect={() => setPreviewing(t)}>
                                <Eye className="size-4" /> Preview
                              </DropdownMenuItem>
                            )}
                            {canChange && !t.is_default && (
                              <DropdownMenuItem
                                disabled={setActive.isPending}
                                onSelect={() => setActive.mutate({ id: t.id, active: !t.is_active })}
                              >
                                <Power className="size-4" /> {t.is_active ? "Turn off" : "Turn on"}
                              </DropdownMenuItem>
                            )}
                            {canDelete && t.certificates_count === 0 && (
                              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(t)}>
                                <Trash2 className="size-4" /> Delete
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <TemplateEditor template={editing} open={editorOpen} onClose={() => setEditorOpen(false)} />

      {previewing && (
        <TemplatePreviewDialog
          name={previewing.name}
          html={previewing.html}
          open
          onClose={() => setPreviewing(null)}
        />
      )}

      <AlertDialog open={deleting != null} onOpenChange={(o) => !o && closeDelete()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &quot;{deleting?.name}&quot;?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteError || "The template is deleted for good. Certificates for its courses use the next one in line."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            {deleteError ? (
              canChange &&
              deleting &&
              !deleting.is_default && (
                <Button
                  loading={setActive.isPending}
                  onClick={() => setActive.mutate({ id: deleting.id, active: false }, { onSuccess: closeDelete })}
                >
                  Turn off
                </Button>
              )
            ) : (
              <Button
                variant="destructive"
                loading={del.isPending}
                onClick={() =>
                  deleting &&
                  del.mutate(deleting.id, {
                    onSuccess: closeDelete,
                    onError: (e) => setDeleteError(apiErrorMessage(e, "Could not delete the template")),
                  })
                }
              >
                Delete
              </Button>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
