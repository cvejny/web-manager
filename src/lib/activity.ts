import type { ActivityEntry } from "@/types";
import { getChannel, getStage } from "@/lib/meta";

/** Lidsky čitelný popis události. `withCompany` = zmínit firmu (v globálním feedu). */
export function describeActivity(entry: ActivityEntry, withCompany = true): string {
  const name = entry.label ?? "";
  switch (entry.type) {
    case "company_created":
      return withCompany ? `Nový klient: ${name}` : "Klient přidán";
    case "stage_changed": {
      const to = entry.to ? getStage(entry.to).label : "";
      return withCompany ? `${name} → ${to}` : `Přesunuto do fáze ${to}`;
    }
    case "contact_logged": {
      const verb = getChannel(entry.channel)?.verb ?? "Kontakt";
      return withCompany ? `${verb}: ${name}` : verb;
    }
    case "rejected":
      return withCompany ? `Odmítnuto: ${name}` : "Označeno jako odmítnuté";
    case "restored":
      return withCompany ? `Obnoveno: ${name}` : "Obnoveno z odmítnutých";
    case "company_deleted":
      return `Smazáno: ${name}`;
    case "task_created":
      return `Úkol: ${name}`;
    case "task_completed":
      return `Hotovo: ${name}`;
    case "task_reopened":
      return `Znovu otevřeno: ${name}`;
    default:
      return name;
  }
}
