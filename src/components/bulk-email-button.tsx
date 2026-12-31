import { Mail } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useRole } from "@/context/role";
import { type ComposeLead, EmailComposer } from "@/pages/leads/components/email-composer";
import type { BulkEmailTargets } from "@/types/email";

/**
 * The bulk bar's "Email": writes one email to exactly the ticked rows. `ids`
 * are students, enrollments or leads (`target`); the backend turns each into
 * its lead, and a person ticked twice gets one email. `people` only feeds the
 * preview (their `id` is the lead id); a student with no lead is left out of
 * it, and the window says they won't get the email.
 */
export function BulkEmailButton({
  target,
  ids,
  people,
  noun = "student",
  onSent,
}: {
  target: keyof BulkEmailTargets;
  ids: number[];
  people: ComposeLead[];
  noun?: string;
  onSent?: () => void;
}) {
  const { can } = useRole();
  const [open, setOpen] = useState(false);
  const bulk = useMemo<BulkEmailTargets>(() => ({ [target]: ids }), [target, ids]);
  // One preview per person, however many of their rows are ticked.
  const unique = useMemo(() => [...new Map(people.map((p) => [p.id, p])).values()], [people]);
  if (!can("email.send")) return null;
  return (
    <>
      <Button size="sm" variant="outline" disabled={ids.length === 0} onClick={() => setOpen(true)}>
        <Mail /> Email
      </Button>
      <EmailComposer
        open={open}
        leads={unique}
        bulk={bulk}
        noun={noun}
        onClose={() => setOpen(false)}
        onSent={onSent}
      />
    </>
  );
}
