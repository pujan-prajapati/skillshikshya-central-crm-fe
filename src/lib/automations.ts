/** Plain words for automations and their steps (Settings › Automations, the ⚡ hint on action chips). */
import type { Automation, AutomationStep, FollowupStep } from "@/types/automations";

/** Names to put in the words, when known. */
export interface StepNames {
  emailName?: (id: number) => string | undefined;
  statusName?: (id: number) => string | undefined;
}

/** "in 1 day at 10:00", "today", "in 3 hours". */
export function followupWhen(step: Pick<FollowupStep, "days" | "time" | "hours">): string {
  if (step.hours != null) return `in ${step.hours} hour${step.hours === 1 ? "" : "s"}`;
  const days = step.days ?? 0;
  const day = days === 0 ? "today" : `in ${days} day${days === 1 ? "" : "s"}`;
  return step.time ? `${day} at ${step.time}` : day;
}

/** A step as a short chip: "WhatsApp", "Follow-up in 1 day", "Email: Welcome", "Status: Busy". */
export function stepChip(step: AutomationStep, names: StepNames = {}): string {
  switch (step.type) {
    case "followup":
      return `Follow-up ${followupWhen(step)}`;
    case "email": {
      const name = names.emailName?.(step.template);
      return name ? `Email: ${name}` : "Email";
    }
    case "sms":
      return "SMS";
    case "whatsapp":
      return "WhatsApp";
    case "status": {
      const name = names.statusName?.(step.status);
      return name ? `Status: ${name}` : "Status";
    }
  }
}

/** A step as what it does: "sends WhatsApp", "adds a follow-up in 1 day". */
function stepDoes(step: AutomationStep, names: StepNames): string {
  switch (step.type) {
    case "followup":
      return `adds a follow-up ${followupWhen(step)}`;
    case "email": {
      const name = names.emailName?.(step.template);
      return name ? `emails "${name}"` : "sends an email";
    }
    case "sms":
      return "sends SMS";
    case "whatsapp":
      return "sends WhatsApp";
    case "status": {
      const name = names.statusName?.(step.status);
      return name ? `sets the status to ${name}` : "changes the status";
    }
  }
}

/** "Sends WhatsApp, adds a follow-up in 1 day". */
export function describeSteps(steps: AutomationStep[], names: StepNames = {}): string {
  const text = steps.map((s) => stepDoes(s, names)).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "When: Switched off (outcome)" / "When: Seems interested (action)". */
export function automationWhen(a: Pick<Automation, "trigger" | "action_name" | "status_name">): string {
  return a.trigger === "action"
    ? `When: ${a.action_name ?? "an action"} (action)`
    : `When: ${a.status_name ?? "an outcome"} (outcome)`;
}
