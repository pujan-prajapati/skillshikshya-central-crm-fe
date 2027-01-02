import { CheckIcon, ChevronDown, Loader2 } from "lucide-react";
import * as React from "react";
import type { ComboboxOption } from "@/components/ui/combobox";
import { Command, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";

/** The value a filter sends for "nothing in this field". */
export const BLANK = "blank";
const BLANK_LABEL = "(Blank)";

interface MultiFilterSelectProps {
  /** The name on the pill: "Course" gives "Course: Python", "Course: 3 selected", "Course: (Blank)". */
  label: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: ComboboxOption[];
  /** Shown when nothing is picked, e.g. "All courses". */
  allLabel: string;
  /** Offer "(Blank)" at the top, sent as `blank`. */
  blank?: boolean;
  /** When given, the list is not filtered here: the search goes to the server. */
  onSearchChange?: (search: string) => void;
  loading?: boolean;
  /** id → label for picks that are not in the current options (a server search page). */
  selectedLabels?: Record<string, string>;
  className?: string;
}

function Box({ checked }: { checked: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-[4px] border",
        checked ? "border-primary bg-primary text-primary-foreground" : "border-input",
      )}
    >
      {checked && <CheckIcon className="size-3.5" />}
    </span>
  );
}

/**
 * A filter pill that picks several values: search, checkboxes, Select all,
 * "(Blank)" at the top and Clear. The same popover parts as MultiCombobox,
 * with a pill trigger like FilterSelect.
 */
export function MultiFilterSelect({
  label,
  values,
  onChange,
  options,
  allLabel,
  blank = false,
  onSearchChange,
  loading = false,
  selectedLabels = {},
  className,
}: MultiFilterSelectProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const debounced = useDebouncedValue(search, 300);
  const serverSearch = !!onSearchChange;

  React.useEffect(() => {
    if (serverSearch) onSearchChange?.(debounced);
  }, [debounced, serverSearch, onSearchChange]);
  React.useEffect(() => {
    if (!open) setSearch("");
  }, [open]);

  const labelFor = (v: string) =>
    v === BLANK ? BLANK_LABEL : (options.find((o) => o.value === v)?.label ?? selectedLabels[v] ?? v);

  const q = search.trim().toLowerCase();
  const visible = serverSearch || !q ? options : options.filter((o) => o.label.toLowerCase().includes(q));
  const showBlank = blank && (!q || BLANK_LABEL.toLowerCase().includes(q) || "blank".includes(q));
  const allVisiblePicked = visible.length > 0 && visible.every((o) => values.includes(o.value));

  const toggle = (v: string) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  const toggleAll = () => {
    const ids = visible.map((o) => o.value);
    onChange(allVisiblePicked ? values.filter((v) => !ids.includes(v)) : [...new Set([...values, ...ids])]);
  };

  const text =
    values.length === 0 ? allLabel : values.length === 1 ? `${label}: ${labelFor(values[0])}` : `${label}: ${values.length} selected`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          aria-expanded={open}
          title={values.length > 1 ? values.map(labelFor).join(", ") : undefined}
          className={cn(
            "border-input bg-card flex h-9 max-w-[16rem] shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm whitespace-nowrap shadow-xs transition-colors outline-none",
            values.length > 0 && "border-brand bg-brand/10 text-brand",
            className,
          )}
        >
          <span className="truncate">{text}</span>
          <ChevronDown className="size-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="flex w-64 flex-col overflow-hidden p-0" align="start">
        <Command shouldFilter={false} className="min-h-0">
          <CommandInput value={search} onValueChange={setSearch} placeholder={`Search ${label.toLowerCase()}…`} />
          <CommandList>
            {showBlank && (
              <CommandItem value={BLANK} onSelect={() => toggle(BLANK)}>
                <Box checked={values.includes(BLANK)} />
                <span className="text-muted-foreground italic">{BLANK_LABEL}</span>
              </CommandItem>
            )}
            {!loading && visible.length > 1 && (
              <CommandItem value="__all" onSelect={toggleAll}>
                <Box checked={allVisiblePicked} />
                <span className="font-medium">{q ? "Select all shown" : "Select all"}</span>
              </CommandItem>
            )}
            {(showBlank || visible.length > 1) && <CommandSeparator className="my-1" />}
            {loading ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
                <Loader2 className="size-4 animate-spin" /> Searching…
              </div>
            ) : visible.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">No results.</p>
            ) : (
              visible.map((o) => (
                <CommandItem key={o.value} value={o.value} onSelect={() => toggle(o.value)}>
                  <Box checked={values.includes(o.value)} />
                  <span className="line-clamp-1">{o.label}</span>
                </CommandItem>
              ))
            )}
          </CommandList>
          {values.length > 0 && (
            <div className="flex items-center justify-between border-t px-3 py-2 text-xs">
              <span className="text-muted-foreground">{values.length} selected</span>
              <button
                type="button"
                className="text-brand cursor-pointer font-medium hover:underline"
                onClick={() => onChange([])}
              >
                Clear
              </button>
            </div>
          )}
        </Command>
      </PopoverContent>
    </Popover>
  );
}
