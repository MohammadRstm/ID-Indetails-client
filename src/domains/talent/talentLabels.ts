import type { ApplicationStatus, ContractType, JobSummary, PortfolioRule, RightToWork, Workplace } from "./talentApi";

export const WORKPLACE: Record<Workplace, string> = { on_site: "On site", hybrid: "Hybrid", remote: "Remote" };

export const CONTRACT: Record<ContractType, string> = { full_time: "Full time", part_time: "Part time", contract: "Contract", internship: "Internship" };

export const PORTFOLIO: Record<PortfolioRule, string> = { not_asked: "Not asked for", optional: "Optional", required: "Required" };

export const RIGHT_TO_WORK: Record<RightToWork, string> = { yes: "Yes", needs_visa: "Needs a visa" };

export const APPLICATION_STATUS: Record<ApplicationStatus, { label: string; badge: string }> = {
    new: { label: "New", badge: "badge badge-new" },
    shortlisted: { label: "Shortlisted", badge: "badge badge-hold" },
    interview: { label: "Interview", badge: "badge badge-hold" },
    offer: { label: "Offer", badge: "badge badge-active" },
    hired: { label: "Hired", badge: "badge badge-completed" },
    not_selected: { label: "Not selected", badge: "badge" },
    withdrew: { label: "Withdrew", badge: "badge badge-archived" },
};

/** A job's state as the list shows it: an open job past its closing day no longer takes applications. */
export function jobState(job: Pick<JobSummary, "status" | "takingApplications">): { label: string; badge: string } {
    if (job.status === "draft") return { label: "Draft", badge: "badge badge-invited" };
    if (job.status === "closed") return { label: "Closed", badge: "badge badge-archived" };
    return job.takingApplications ? { label: "Open", badge: "badge badge-active" } : { label: "Past its closing day", badge: "badge badge-hold" };
}

/** Where someone came from: the careers page, a tag in its address (?source=linkedin), or staff. */
export function sourceLabel(source: string | null): string {
    if (!source) return "Careers page";
    if (source === "staff") return "Added by staff";
    return source.replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** A job's place: "Beirut, Lebanon · Hybrid". */
export function placeOf(job: Pick<JobSummary, "city" | "country" | "workplace">): string {
    return `${[job.city, job.country].filter(Boolean).join(", ")} · ${WORKPLACE[job.workplace]}`;
}
