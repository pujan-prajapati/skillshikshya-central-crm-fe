import { FileDown, Maximize2, Minimize2, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useCertificateTemplatePreview, useOpenTemplatePdf } from "@/hooks/use-certificate-templates";
import { apiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

/** The website admin's frame: an A4 landscape page at 96 dpi. */
const PAGE_W = 1123;
const PAGE_H = 794;

/** WeasyPrint uses an A4 portrait page with margins unless the template sets its own. */
export const PDF_PAGE_HINT = (
  <>
    PDF cut off? Add{" "}
    <code className="font-mono">
      @page {"{"} size: A4 landscape; margin: 0 {"}"}
    </code>{" "}
    to the template&apos;s &lt;style&gt;.
  </>
);

/**
 * A filled certificate at its real size, scaled to the box's width; a page
 * taller than the box scrolls. allow-same-origin only lets the CRM read the
 * page's size: without allow-scripts, scripts in a template never run.
 */
export function CertificateFrame({
  html,
  loading,
  error,
  className,
}: {
  html?: string;
  loading?: boolean;
  error?: string;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState({ w: PAGE_W, h: PAGE_H });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setWidth(el.clientWidth);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The page as laid out in an A4-wide window: at least A4, wider or taller when the design is.
  const measure = (frame: HTMLIFrameElement) => {
    const doc = frame.contentDocument;
    if (!doc?.documentElement) return;
    // Lay it out in an A4 window first, so a page that got shorter shrinks back.
    frame.style.width = `${PAGE_W}px`;
    frame.style.height = `${PAGE_H}px`;
    const root = doc.documentElement;
    const body = doc.body;
    const w = Math.max(PAGE_W, root.scrollWidth, body?.scrollWidth ?? 0);
    const h = Math.max(PAGE_H, root.scrollHeight, body?.scrollHeight ?? 0);
    // Set here too: an unchanged size doesn't re-render, and the A4 size above would stay.
    frame.style.width = `${w}px`;
    frame.style.height = `${h}px`;
    setPage({ w, h });
  };

  const scale = width ? width / page.w : 0;

  return (
    <div className={cn("relative flex w-full min-h-0 flex-col", className)}>
      <div
        ref={box}
        style={{ scrollbarGutter: "stable" }}
        className="min-h-0 w-full flex-1 overflow-x-hidden overflow-y-auto rounded-lg border bg-neutral-100"
      >
        {html ? (
          <div className="relative" style={{ height: page.h * scale }}>
            <iframe
              title="Certificate preview"
              srcDoc={html}
              sandbox="allow-same-origin"
              onLoad={(e) => measure(e.currentTarget)}
              // Scrolling belongs to the box around it, not the page inside.
              className="pointer-events-none absolute top-0 left-0 block origin-top-left border-0 bg-white"
              style={{
                width: page.w,
                height: page.h,
                transform: `scale(${scale})`,
              }}
            />
          </div>
        ) : (
          <div className="aspect-[1123/794] w-full">
            {error ? (
              <p className="text-muted-foreground flex size-full items-center justify-center p-6 text-center text-sm">
                {error}
              </p>
            ) : loading ? (
              <div className="space-y-3 p-6">
                <Skeleton className="h-8 w-1/3" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ) : (
              <p className="text-muted-foreground flex size-full items-center justify-center p-6 text-center text-sm">
                Write some HTML to see it here.
              </p>
            )}
          </div>
        )}
      </div>
      {loading && html && (
        <span className="bg-background/80 absolute top-2 right-4 rounded-full p-1.5 shadow-sm">
          <Spinner className="size-3.5" />
        </span>
      )}
    </div>
  );
}

/** The {{tokens}} the CRM doesn't fill; they print as typed. A warning, never an error. */
export function UnknownTokensWarning({ tokens, className }: { tokens: string[]; className?: string }) {
  if (!tokens.length) return null;
  const shown = tokens.map((t) => (t.startsWith("{{") ? t : `{{${t}}}`));
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800",
        className,
      )}
    >
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      <span>
        These aren&apos;t filled by the CRM: <span className="font-mono">{shown.join(", ")}</span>
      </span>
    </p>
  );
}

/** HTML and PDF preview of a template, with made-up student values. Needs the add or change template right. */
export function TemplatePreviewDialog({
  name,
  html,
  open,
  onClose,
  startFull = false,
}: {
  name: string;
  html: string;
  open: boolean;
  onClose: () => void;
  /** Open full screen (the editor's Full screen button). */
  startFull?: boolean;
}) {
  const [full, setFull] = useState(startFull);
  const preview = useCertificateTemplatePreview(open ? html : null);
  const pdf = useOpenTemplatePdf();

  useEffect(() => {
    if (open) setFull(startFull);
  }, [open, startFull]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={cn(
          "flex flex-col",
          full ? "h-[100dvh] max-h-none w-screen max-w-none rounded-none sm:max-w-none" : "sm:max-w-5xl",
        )}
      >
        <DialogHeader className="pr-8">
          <DialogTitle>Preview · {name}</DialogTitle>
          <DialogDescription>
            Made-up student values; the organisation, signer, signature and stamp are the real ones. The PDF is what
            students get, and can look a little different. {PDF_PAGE_HINT}
          </DialogDescription>
        </DialogHeader>
        <CertificateFrame
          html={preview.data?.html}
          loading={preview.isFetching}
          error={preview.isError ? apiErrorMessage(preview.error, "Could not preview the template") : undefined}
          className={full ? "min-h-0 flex-1" : "max-h-[65dvh]"}
        />
        <UnknownTokensWarning tokens={preview.data?.unknown_tokens ?? []} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={() => setFull((f) => !f)}>
            {full ? <Minimize2 /> : <Maximize2 />} {full ? "Exit full screen" : "Full screen"}
          </Button>
          <Button variant="outline" loading={pdf.isPending} onClick={() => pdf.mutate(html)}>
            <FileDown /> PDF
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
