/** GET /permissions/grouped/: the rights a role can be given, as the Roles screen shows them. */
export interface RightItem {
  id: number;
  /** "app.codename", as in user_permissions. */
  perm: string;
  codename: string;
  /** Checkbox text: "See", "Add", "Edit", "Delete" or a special right's name. */
  label: string;
  /** Help text; "" when the label says enough. */
  description: string;
}

/** One kind of record, e.g. "Calls" or "Settings › Fonepay". */
export interface RightGroup {
  key: string;
  title: string;
  rights: RightItem[];
}

export interface RightSection {
  section: string;
  groups: RightGroup[];
}

export interface GroupedRights {
  sections: RightSection[];
}
