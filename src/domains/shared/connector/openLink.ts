import type { Schemas } from "@/api/types";
import type { Permissions } from "@/app/permissions/permissions";
import { domainHome } from "@/app/routing/home";
import type { LogWorkOptions } from "@/domains/design/work/logWorkStore";
import { stepOf } from "@/domains/shared/proton/uiCommands";

/** The fields of a command that are numbers: an address holds only text. */
const NUMBERS: readonly string[] = ["id", "itemId", "parentId", "clientId", "year", "month"] satisfies (keyof Schemas["ProtonUiCommand"])[];

/** Contact the developer is a window of the app's own frame, but everyone also has its form in their Settings. */
function contactPath(p: Permissions): string | null {
    for (const domain of [...p.visibleDomains, "website", "social", "talent"]) {
        const step = stepOf({ type: "open_surface", surface: "settings_section", settingsSection: "contact", domain }, p, null);
        if (step?.kind === "go") return step.path;
    }
    return null;
}

/** `logWork`: the log work window opens there too. */
export type LinkTarget = { path: string; logWork?: LogWorkOptions };

/**
 * Where a link given in Claude or ChatGPT leads. It holds what Proton would have opened (a page's name and ids), so it
 * is read as Proton's own command is, with the same checks. A link only ever opens something: one that would change a
 * setting or fill in a form leads nowhere, and so does a page this person can't open.
 */
export function targetOf(params: URLSearchParams, p: Permissions): LinkTarget | null {
    const command = Object.fromEntries([...params].map(([field, value]) => [field, NUMBERS.includes(field) ? Number(value) : value]));
    const step = stepOf(command, p, null);
    if (step?.kind === "go") return { path: step.path };
    if (step?.kind === "log_work") return { path: domainHome(p, "design"), logWork: step.options ?? {} };
    if (step?.kind === "opener") {
        const path = contactPath(p);
        return path ? { path } : null;
    }
    return null;
}
