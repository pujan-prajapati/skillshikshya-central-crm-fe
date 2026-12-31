/** Email templates: the emails the CRM sends by itself, saved emails and SMS / WhatsApp texts, and the look of every email. */
import { useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useRole } from "@/context/role";
import { AutomaticEmails } from "./automatic-emails";
import { EmailDesignForm } from "./email-design";
import { SavedTemplates } from "./saved-templates";
import { SavedTexts } from "./saved-texts";

type Tab = "automatic" | "saved" | "texts" | "design";

export default function EmailTemplatesPage() {
  const { can } = useRole();
  // Automatic emails and the design each have their own right.
  const automatic = can("emails.automatic");
  const design = can("emails.design");
  // Saved emails need the email template right; someone with only automatic or design doesn't see it.
  const saved = can("email.templates.view");
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab") as Tab | null;
  const first: Tab = automatic ? "automatic" : saved ? "saved" : "texts";
  const allowed: Tab[] = [
    ...(automatic ? (["automatic"] as const) : []),
    ...(saved ? (["saved"] as const) : []),
    "texts",
    ...(design ? (["design"] as const) : []),
  ];
  const tab: Tab = asked && allowed.includes(asked) ? asked : first;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Email templates</h1>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setParams(v === first ? {} : { tab: v }, { replace: true })}
        className="space-y-4"
      >
        <TabsList>
          {automatic && <TabsTrigger value="automatic">Automatic</TabsTrigger>}
          {saved && <TabsTrigger value="saved">Saved emails</TabsTrigger>}
          <TabsTrigger value="texts">Saved texts</TabsTrigger>
          {design && <TabsTrigger value="design">Design</TabsTrigger>}
        </TabsList>
        {automatic && (
          <TabsContent value="automatic">
            <AutomaticEmails />
          </TabsContent>
        )}
        {saved && (
          <TabsContent value="saved">
            <SavedTemplates />
          </TabsContent>
        )}
        <TabsContent value="texts">
          <SavedTexts />
        </TabsContent>
        {design && (
          <TabsContent value="design">
            <EmailDesignForm />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
