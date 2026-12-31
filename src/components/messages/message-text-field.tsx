import { AlertTriangle, Braces, BookmarkCheck } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { VariableMenu } from "@/components/email/email-fields";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { useMessageTemplates } from "@/hooks/use-messages";
import { messageTextProblems, smsParts } from "@/lib/messages";
import { cn } from "@/lib/utils";
import type { EmailVariable } from "@/types/email";
import type { MessageChannel, MessageTemplate } from "@/types/messages";

/**
 * "Saved texts": pick one to fill the box. Lists the channel's texts and
 * those for both, most used first. Hidden when there are none.
 */
export function SavedTextPicker({
  channel,
  onPick,
}: {
  channel?: MessageChannel;
  onPick: (template: MessageTemplate) => void;
}) {
  const [open, setOpen] = useState(false);
  const q = useMessageTemplates(channel ? { channel } : {});
  const texts = q.data ?? [];
  if (texts.length === 0) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" size="sm" variant="ghost" className="h-7">
          <BookmarkCheck /> Saved texts
        </Button>
      </PopoverTrigger>
      <PopoverContent portal={false} align="end" className="w-96 max-w-[calc(100vw-2rem)] p-0">
        <Command>
          <CommandInput placeholder="Search saved texts" />
          <CommandList className="max-h-80">
            <CommandEmpty>No saved text found</CommandEmpty>
            <CommandGroup>
              {texts.map((t) => (
                <CommandItem
                  key={t.id}
                  value={`${t.name} ${t.text} #${t.id}`}
                  onSelect={() => {
                    onPick(t);
                    setOpen(false);
                  }}
                  className="flex-col items-stretch gap-0.5"
                >
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{t.name}</span>
                    {t.channel === "" && (
                      <Badge variant="outline" className="shrink-0">
                        SMS + WhatsApp
                      </Badge>
                    )}
                    {t.use_count > 0 && (
                      <span className="text-muted-foreground ml-auto shrink-0 text-xs">Used {t.use_count}×</span>
                    )}
                  </span>
                  <span className="text-muted-foreground line-clamp-2 text-xs">{t.text}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export interface MessageTextFieldProps {
  id: string;
  label?: React.ReactNode;
  value: string;
  onChange: (text: string) => void;
  /** "" = for both channels: SMS parts and the SMS limit apply. */
  channel: MessageChannel | "";
  maxLength: number;
  /** The variables it may use. Unknown ones are flagged once this is non-empty. */
  variables: EmailVariable[];
  /** Show the "Saved texts" picker; picking fills the box. */
  onPickSaved?: (template: MessageTemplate) => void;
  /** The server's message for this field. */
  error?: string;
  /** Shown after the SMS count, e.g. " per person". */
  partsSuffix?: string;
  /** The SMS count when the server knows better (the longest filled-in text); else counted here. */
  parts?: number | null;
  rows?: number;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Extra things in the header row, before the pickers. */
  actions?: React.ReactNode;
  /** Below the warnings. */
  children?: React.ReactNode;
}

/**
 * A plain-text SMS / WhatsApp box: the variable picker, saved texts, a
 * counter, "≈ 2 SMS", and warnings for unknown variables, one-brace
 * variables and too much text. Parents gate saving with messageTextProblems().
 */
export function MessageTextField({
  id,
  label = "Message",
  value,
  onChange,
  channel,
  maxLength,
  variables,
  onPickSaved,
  error,
  partsSuffix = "",
  parts: partsGiven,
  rows = 6,
  placeholder = "Hi {{first_name}}, …",
  autoFocus,
  disabled,
  actions,
  children,
}: MessageTextFieldProps) {
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const known = useMemo(() => (variables.length ? new Set(variables.map((v) => v.key)) : null), [variables]);
  const problems = messageTextProblems(value, known, maxLength);
  const parts = channel !== "whatsapp" && value.length > 0 ? (partsGiven || smsParts(value)) : null;

  function insert(key: string) {
    const el = boxRef.current;
    const token = `{{${key}}}`;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    onChange(value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + token.length, start + token.length);
    });
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <div className="flex flex-wrap items-center gap-1">
          {actions}
          {onPickSaved && !disabled && (
            <SavedTextPicker channel={channel || undefined} onPick={onPickSaved} />
          )}
          {variables.length > 0 && !disabled && (
            <VariableMenu variables={variables} onPick={insert}>
              <Button type="button" size="sm" variant="ghost" className="h-7">
                <Braces /> Variable
              </Button>
            </VariableMenu>
          )}
        </div>
      </div>
      <Textarea
        id={id}
        ref={boxRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={rows}
        placeholder={placeholder}
        aria-invalid={problems.tooLong || error ? true : undefined}
        autoFocus={autoFocus}
        disabled={disabled}
      />
      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
        <span>
          {parts != null ? `≈ ${parts} SMS${partsSuffix}${parts > 1 ? " (each part is charged)" : ""}` : ""}
        </span>
        <span className={cn("tabular-nums", problems.tooLong && "text-destructive font-medium")}>
          {value.length} / {maxLength}
        </span>
      </div>
      {error && <p className="text-destructive text-xs">{error}</p>}
      {problems.unknown.length > 0 && (
        <p className="text-destructive flex items-start gap-1.5 text-xs">
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          Not a variable: {problems.unknown.map((k) => `{{${k}}}`).join(", ")}
        </p>
      )}
      {problems.oneBrace.length > 0 && (
        <p className="text-destructive flex items-start gap-1.5 text-xs">
          <AlertTriangle className="mt-px size-3.5 shrink-0" />
          Write variables with two braces each side: {problems.oneBrace.map((k) => `{{${k}}}`).join(", ")}
        </p>
      )}
      {children}
    </div>
  );
}
