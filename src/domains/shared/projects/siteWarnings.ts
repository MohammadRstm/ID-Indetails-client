import type { Schemas } from "@/api/types";
import { companyToday } from "@/shared/format/time";
import type { ProjectSummary } from "./projectsApi";

type Facts = { warning: Schemas["SiteWarningKind"]; days: number; progressPct: number; plannedPct: number | null };

/**
 * A site's warning in words, the same in the bell and on the site: "Paint is due in 3 days", and how much of it is done.
 * `what` is the work type, or the site.
 */
export function siteWarningWords(what: string, { warning, days, progressPct, plannedPct }: Facts): { text: string; sub: string } {
    const count = `${days} ${days === 1 ? "day" : "days"}`;
    const done = `${progressPct}% done`;
    switch (warning) {
        case "deadline_near":
            return { text: `${what} is due ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${count}`}`, sub: done };
        case "deadline_passed":
            return { text: `${what} is ${count} late`, sub: done };
        case "behind":
            return { text: `${what} is behind its plan`, sub: `${done}, ${plannedPct ?? 0}% planned by today` };
        case "quiet":
            return { text: `Nothing logged on ${what} for ${count}`, sub: done };
    }
}

/** An active site past its own deadline before it is done, or with a work type past its own. */
export function isLateSite(p: ProjectSummary): boolean {
    return p.domain === "execution" && p.status === "active"
        && (p.lateWorkTypes > 0 || (p.targetDate != null && p.targetDate < companyToday() && p.progressPct < 100));
}
