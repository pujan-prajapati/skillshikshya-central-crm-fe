import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { TypedInCheck } from "@/types/email";

export type ExtraKind = "email" | "sms" | "whatsapp";

const PLACEHOLDER: Record<ExtraKind, string> = {
  email: "Also send to: boss@company.com, hr@company.com",
  sms: "Also send to: 9801234567, 9812345678",
  whatsapp: "Also send to: 9801234567, +61 412 345 678",
};

/** "First name", "First name and Course", "First name, Course and Counselor". */
function andList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/**
 * "Also send to": addresses or numbers typed in besides the people picked, sent
 * as typed (the server splits them). Under it, what the bulk send's check says.
 */
export function ExtraRecipientsField({
  id,
  kind,
  value,
  onChange,
  check,
  error,
}: {
  id: string;
  kind: ExtraKind;
  value: string;
  onChange: (value: string) => void;
  /** The dry run's reading of what's typed; undefined while it runs. */
  check?: TypedInCheck;
  /** The server's refusal (400) for this field. */
  error?: string;
}) {
  const typed = value.trim() !== "";
  const going = check?.sending.length ?? 0;
  const picked = check?.already_picked ?? 0;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-muted-foreground font-normal">
        Also send to
      </Label>
      <Input
        id={id}
        type="text"
        inputMode={kind === "email" ? "email" : "tel"}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={PLACEHOLDER[kind]}
        aria-invalid={typed && (!!error || (check?.invalid.length ?? 0) > 0) ? true : undefined}
        className="h-9"
      />
      {typed && (error || check) && (
        <div className="space-y-0.5 text-xs">
          {error ? (
            <p className="text-destructive">{error}</p>
          ) : (
            check && (
              <>
                {check.invalid.length > 0 && <p className="text-destructive">Not valid: {check.invalid.join(", ")}.</p>}
                <p className="text-muted-foreground">
                  {going === 0 ? "No extra will get it." : `${going} extra will get it.`}
                  {picked > 0 && ` ${picked} ${picked === 1 ? "is" : "are"} already picked.`}
                </p>
                {check.blank.length > 0 && (
                  <p className="text-amber-700 dark:text-amber-500">
                    For typed-in recipients, {andList(check.blank)} will be blank.
                  </p>
                )}
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}
