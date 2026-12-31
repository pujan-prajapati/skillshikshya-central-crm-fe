import { Zap } from "lucide-react";
import { useMemo } from "react";
import { Chip } from "@/components/chips";
import { useRole } from "@/context/role";
import { useAutomations } from "@/hooks/use-automations";
import { pickableActions, useLeadActions } from "@/hooks/use-lead-actions";
import { describeSteps } from "@/lib/automations";
import type { ApiLeadAction } from "@/types/leads-api";

/** The actions from Settings › Actions as chips; a second tap clears the pick. `children` go after them. */
export function ActionChips({
  value,
  onChange,
  converted,
  children,
}: {
  value: number | null;
  onChange: (action: ApiLeadAction | null) => void;
  converted?: boolean;
  children?: React.ReactNode;
}) {
  const { can } = useRole();
  const actionsQ = useLeadActions();
  const actions = pickableActions(actionsQ.data, { canMove: can("leads.edit"), converted });
  // ⚡ on an action that runs an automation, with what it does as the tooltip.
  const automationsQ = useAutomations({ is_active: true });
  const hints = useMemo(() => {
    const byAction = new Map<number, string[]>();
    for (const a of automationsQ.data ?? []) {
      if (a.trigger !== "action" || a.action == null || !a.is_active) continue;
      byAction.set(a.action, [...(byAction.get(a.action) ?? []), `Automation: ${describeSteps(a.steps)}`]);
    }
    return byAction;
  }, [automationsQ.data]);
  return (
    <div role="group" aria-label="Action" className="flex flex-wrap gap-1.5">
      {actions.map((a) => (
        <Chip
          key={a.id}
          active={value === a.id}
          onClick={() => onChange(value === a.id ? null : a)}
          title={hints.get(a.id)?.join("\n")}
        >
          {hints.has(a.id) && <Zap aria-hidden className="text-yellow-600" />}
          {a.name}
        </Chip>
      ))}
      {children}
    </div>
  );
}
