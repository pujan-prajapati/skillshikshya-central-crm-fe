/** Server rights (app.codename) the UI checks, shared by role.tsx and the Settings page. */

/** One Settings page's right: seeing and saving it, its Test button included. */
export const SETTINGS_PAGE_PERMS = {
  storage: "global_config.change_storagesettings",
  email: "global_config.change_emailsettings",
  organisation: "global_config.change_organisationsettings",
  certificate: "global_config.change_certificatesettings",
  lead_exports: "global_config.change_leadexportsettings",
  tidycal: "global_config.change_tidycalsettings",
  fonepay: "global_config.change_fonepaysettings",
  messaging: "global_config.change_messagingsettings",
  orbitchat: "orbitchat.change_orbitchatsettings",
} as const;

/** add / change / delete of a model, e.g. crud("lead", "leadstatus"). */
export function crudPerms(app: string, model: string): string[] {
  return ["add", "change", "delete"].map((a) => `${app}.${a}_${model}`);
}

/** The vocabulary edited on Settings, by section key, as app.model. */
export const SETTINGS_VOCAB_MODELS = {
  sectors: "lead.sector",
  sources: "lead.leadsource",
  campaigns: "lead.campaign",
  statuses: "lead.leadstatus",
  actions: "lead.leadaction",
  automations: "lead.automation",
  priorities: "lead.leadpriority",
  tags: "lead.leadtag",
  learning_modes: "lead.learningmode",
  institutions: "lead.institution",
  payment_accounts: "lead.paymentaccount",
} as const;
