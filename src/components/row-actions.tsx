import { MoreHorizontal } from "lucide-react";
import { Fragment } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * From which page width an action shows as a button in the row. The page is
 * the `@container/main` box, so an open sidebar or a narrow window counts.
 * - "always": at every width (the one action narrow rows keep, e.g. Call);
 * - "medium": from 48rem of page up (Call, WhatsApp and the main action);
 * - "wide": from 64rem of page up (the rest of the row's buttons);
 * - "menu": never in the row, only in the "…" menu.
 */
export type RowActionInline = "always" | "medium" | "wide" | "menu";

export interface RowAction {
  /** Unique within the row. */
  key: string;
  /** The button text, and the menu item's text. */
  label: string;
  icon?: React.ReactNode;
  /** Runs on click (in the row) or select (in the menu). */
  onSelect?: () => void;
  /** A link instead: `tel:`, a WhatsApp URL (set `external`) or an app route (starts with "/"). */
  href?: string;
  /** Open `href` in a new tab. */
  external?: boolean;
  /** When the action is a button in the row (default "wide"). The menu always has it. */
  inline?: RowActionInline;
  /** In the row as an icon button (the label is its title). */
  iconOnly?: boolean;
  /** Row button look: "outline" (default) or "ghost" (icon actions like Call). */
  variant?: "outline" | "ghost";
  /** Extra classes on the row button (e.g. a brand colour for the main action). */
  className?: string;
  /** Red in the menu (Delete). */
  destructive?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** A line above it in the menu. */
  separator?: boolean;
  /** Keyboard shortcut on the row button (aria-keyshortcuts), e.g. "C". */
  shortcut?: string;
}

interface RowActionsProps {
  /** One list feeds the row buttons and the "…" menu. Falsy entries are skipped, so `can && {...}` works. */
  actions: (RowAction | false | null | undefined)[];
  /** The "…" button's label (default "More actions"). */
  menuLabel?: string;
  className?: string;
}

const SHOW: Record<Exclude<RowActionInline, "menu">, string> = {
  always: "inline-flex",
  medium: "hidden @3xl/main:inline-flex",
  wide: "hidden @5xl/main:inline-flex",
};

function RowButton({ a }: { a: RowAction }) {
  const inline = a.inline ?? "wide";
  if (inline === "menu") return null;
  const icon = a.iconOnly;
  const variant = a.variant ?? (icon ? "ghost" : "outline");
  const content = (
    <>
      {a.icon}
      {!icon && a.label}
    </>
  );
  const common = {
    variant,
    size: icon ? ("icon" as const) : ("sm" as const),
    title: a.label,
    "aria-label": icon ? a.label : undefined,
    "aria-keyshortcuts": a.shortcut,
    className: cn(SHOW[inline], icon && "size-8", a.className),
  };
  if (a.href && !a.disabled) {
    return (
      <Button {...common} asChild>
        {a.href.startsWith("/") ? (
          <Link to={a.href}>{content}</Link>
        ) : (
          <a href={a.href} {...(a.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {content}
          </a>
        )}
      </Button>
    );
  }
  return (
    <Button {...common} disabled={a.disabled} loading={a.loading} onClick={a.onSelect}>
      {content}
    </Button>
  );
}

function MenuEntry({ a }: { a: RowAction }) {
  const variant = a.destructive ? "destructive" : undefined;
  if (a.href && !a.disabled) {
    return (
      <DropdownMenuItem asChild variant={variant}>
        {a.href.startsWith("/") ? (
          <Link to={a.href}>
            {a.icon}
            {a.label}
          </Link>
        ) : (
          <a href={a.href} {...(a.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {a.icon}
            {a.label}
          </a>
        )}
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuItem variant={variant} disabled={a.disabled || a.loading} onSelect={() => a.onSelect?.()}>
      {a.icon}
      {a.label}
    </DropdownMenuItem>
  );
}

/**
 * A row's actions: as buttons where the page is wide enough, and all of them
 * in the "…" menu at every width, so nothing is ever cut off.
 *
 * ```tsx
 * <RowActions actions={[
 *   { key: "call", label: "Call", icon: <Phone />, href: telHref(phone), inline: "always", iconOnly: true },
 *   { key: "wa", label: "WhatsApp", icon: <MessageCircle />, href: whatsappHref(phone), external: true, inline: "medium", iconOnly: true },
 *   can.pay && { key: "pay", label: "Record payment", icon: <Wallet />, onSelect: pay, inline: "medium" },
 *   { key: "log", label: "Log call", icon: <PhoneCall />, onSelect: log },          // wide only
 *   can.delete && { key: "delete", label: "Delete", icon: <Trash2 />, onSelect: del, inline: "menu", destructive: true, separator: true },
 * ]} />
 * ```
 */
export function RowActions({ actions, menuLabel = "More actions", className }: RowActionsProps) {
  const list = actions.filter((a): a is RowAction => !!a);
  if (list.length === 0) return null;
  return (
    <div className={cn("flex items-center justify-end gap-0.5", className)} onClick={(e) => e.stopPropagation()}>
      {list.map((a) => (
        <RowButton key={a.key} a={a} />
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="size-8 rounded-full" aria-label={menuLabel} title={menuLabel}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          {list.map((a, i) => (
            <Fragment key={a.key}>
              {a.separator && i > 0 && <DropdownMenuSeparator />}
              <MenuEntry a={a} />
            </Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
