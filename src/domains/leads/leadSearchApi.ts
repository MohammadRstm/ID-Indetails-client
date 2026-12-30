import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Schemas } from "@/api/types";
import { money } from "@/shared/format/money";
import type { IconName } from "@/shared/icons/icons";

export type Leads = Schemas["LeadsResponse"];
export type LeadRow = Schemas["LeadSummaryResponse"];
export type Lead = Schemas["LeadResponse"];
export type LeadEvidence = Schemas["LeadEvidenceResponse"];
export type LeadLabel = Schemas["LeadLabel"];
export type LeadStatus = Schemas["LeadStatus"];
export type LeadStage = Schemas["LeadStage"];
export type LeadIntent = Schemas["LeadIntent"];
export type LeadService = NonNullable<Schemas["LeadService"]>;
export type LeadUpdate = Schemas["UpdateLeadRequest"];
export type Searches = Schemas["LeadSearchRunsResponse"];
export type Search = Schemas["LeadSearchRunResponse"];
export type SearchKind = Schemas["LeadSearchRunKind"];
export type SearchDetail = Schemas["LeadSearchRunDetailResponse"];
export type SearchStatus = Schemas["ResearchSearchStatus"];
export type StopReason = NonNullable<Schemas["LeadSearchStopReason"]>;
export type Estimate = Schemas["LeadSearchEstimateResponse"];
export type Profile = Schemas["LeadSearchSettingsResponse"];
export type ProfileUpdate = Schemas["UpdateLeadSearchSettingsRequest"];
export type Market = Schemas["LeadMarketResponse"];
export type Objectives = Schemas["LeadObjectivesResponse"];
export type Objective = Schemas["LeadObjectiveResponse"];
export type ObjectiveRequest = Schemas["LeadObjectiveRequest"];
export type ObjectiveWindow = Schemas["LeadObjectiveWindow"];
export type ObjectivePair = Schemas["LeadObjectivePairResponse"];
export type DraftEstimate = Schemas["LeadObjectiveDraftEstimateResponse"];
export type DraftRequest = Schemas["DraftLeadObjectivesRequest"];

const ROOT = "/lead-search";
/** How often a queued or running search is read again: there is no live signal for it. */
export const SEARCH_POLL_MS = 5000;

export type LeadsParams = {
    market?: string;
    language?: string;
    label?: LeadLabel;
    status?: LeadStatus;
    includeHidden?: boolean;
    page: number;
    pageSize: number;
};

/** A page of leads, soonest deadline first, then the best scores. Empty filters are left out. */
export function useLeads(params: LeadsParams) {
    const asked = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== false)) as LeadsParams;
    return useQuery({
        queryKey: keys.leadSearch.leads.list(asked),
        queryFn: async () => (await http.get<Leads>(`${ROOT}/leads`, { params: asked })).data,
        placeholderData: keepPreviousData,
    });
}

/** One lead with its quotes, what found it, the client it matched and the last deeper look. */
export function useLead(id: number | null) {
    return useQuery({
        queryKey: keys.leadSearch.leads.one(id ?? 0),
        queryFn: async () => (await http.get<Lead>(`${ROOT}/leads/${id}`)).data,
        enabled: id != null,
    });
}

/** Shortlists or dismisses a lead, or changes its note (lead_search:run). */
export function useUpdateLead(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: LeadUpdate) => (await http.patch<Lead>(`${ROOT}/leads/${id}`, body)).data,
        onSuccess: () => { void invalidate(keys.leadSearch.leads.all); },
    });
}

/** Queues a deeper look at a lead that matches no client (lead_search:run). It runs in the background. */
export function useStartDeeperLook(leadId: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async () => (await http.post<Search>(`${ROOT}/leads/${leadId}/deeper-look`)).data,
        onSuccess: () => { void invalidate(keys.leadSearch.searches.all); },
    });
}

export const isRunning = (s: Pick<Search, "status">) => s.status === "queued" || s.status === "running";

/**
 * The searches, deeper looks and drafting runs, newest first, with the month's spend against its cap. Read again while
 * one runs; once it ends, the leads and objectives are read again too, since it added or changed some.
 */
export function useSearches(page: number, pageSize: number) {
    const query = useQuery({
        queryKey: keys.leadSearch.searches.list({ page, pageSize }),
        queryFn: async () => (await http.get<Searches>(`${ROOT}/searches`, { params: { page, pageSize } })).data,
        placeholderData: keepPreviousData,
        refetchInterval: (q) => (q.state.data?.items.some(isRunning) ? SEARCH_POLL_MS : false),
    });
    useLeadsAfterRun(query.data?.items.some(isRunning) ?? false);
    return query;
}

/** One search or deeper look, with what it spent with each provider. Read again while it runs. */
export function useSearch(id: number | null) {
    const query = useQuery({
        queryKey: keys.leadSearch.searches.one(id ?? 0),
        queryFn: async () => (await http.get<SearchDetail>(`${ROOT}/searches/${id}`)).data,
        enabled: id != null,
        refetchInterval: (q) => (q.state.data && isRunning(q.state.data.run) ? SEARCH_POLL_MS : false),
    });
    useLeadsAfterRun(!!query.data && isRunning(query.data.run));
    return query;
}

/** Reads the leads, the objectives and the searches again once a run that was being followed ends. */
function useLeadsAfterRun(running: boolean) {
    const invalidate = useInvalidate();
    const was = useRef(running);
    useEffect(() => {
        if (was.current && !running) void invalidate(keys.leadSearch.leads.all, keys.leadSearch.objectives, keys.leadSearch.searches.all);
        was.current = running;
    }, [running, invalidate]);
}

/** What a search would cost now, step by step, and whether it can start. Read only while the start window is open. */
export function useSearchEstimate(enabled: boolean) {
    return useQuery({
        queryKey: keys.leadSearch.searches.estimate,
        queryFn: async () => (await http.get<Estimate>(`${ROOT}/searches/estimate`)).data,
        enabled,
        staleTime: 0,
    });
}

/** Queues a search over the active objectives (lead_search:run). */
export function useStartSearch() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async () => (await http.post<Search>(`${ROOT}/searches`)).data,
        onSuccess: () => { void invalidate(keys.leadSearch.searches.all); },
    });
}

/** Cancels a queued or running search, deeper look or drafting run (lead_search:run): it stops before its next step. */
export function useCancelSearch() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (id: number) => (await http.post<Search>(`${ROOT}/searches/${id}/cancel`)).data,
        onSuccess: () => { void invalidate(keys.leadSearch.searches.all); },
    });
}

/** The company profile every search is given. */
export function useLeadSearchProfile() {
    return useQuery({
        queryKey: keys.leadSearch.settings,
        queryFn: async () => (await http.get<Profile>(`${ROOT}/settings`)).data,
    });
}

/**
 * Saves the whole profile (lead_search:run). The pages to check change what a search costs, and its markets and
 * languages are what the objectives' gaps are counted over.
 */
export function useSaveProfile() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: ProfileUpdate) => (await http.put<Profile>(`${ROOT}/settings`, body)).data,
        onSuccess: () => { void invalidate(keys.leadSearch.settings, keys.leadSearch.objectives, keys.leadSearch.searches.estimate); },
    });
}

export function useObjectives() {
    return useQuery({
        queryKey: keys.leadSearch.objectives,
        queryFn: async () => (await http.get<Objectives>(`${ROOT}/objectives`)).data,
    });
}

/** Adds an objective, or changes one (lead_search:run). Switching a draft on makes it an ordinary objective. */
export function useSaveObjective(id: number | null) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: ObjectiveRequest) => (id == null
            ? await http.post<Objective>(`${ROOT}/objectives`, body)
            : await http.put<Objective>(`${ROOT}/objectives/${id}`, body)).data,
        onSuccess: () => { void invalidate(keys.leadSearch.objectives, keys.leadSearch.searches.estimate); },
    });
}

/** Discards a draft that was never switched on (lead_search:run): it is deleted. Other objectives are switched off. */
export function useDiscardDraft() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (id: number) => { await http.delete(`${ROOT}/objectives/${id}`); },
        onSuccess: () => { void invalidate(keys.leadSearch.objectives); },
    });
}

/** What drafting objectives would cost now, and whether it can start. Read only while the drafting window is open. */
export function useDraftEstimate(enabled: boolean) {
    return useQuery({
        queryKey: keys.leadSearch.draftEstimate,
        queryFn: async () => (await http.get<DraftEstimate>(`${ROOT}/objectives/drafts/estimate`)).data,
        enabled,
        staleTime: 0,
    });
}

/**
 * Asks Claude to draft objectives (lead_search:run): for one market and language, or, with neither, where the
 * objectives are thin. It runs in the background like a search, and its drafts are added switched off.
 */
export function useStartDrafting() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: DraftRequest) => (await http.post<Search>(`${ROOT}/objectives/drafts`, body)).data,
        onSuccess: () => { void invalidate(keys.leadSearch.searches.all, keys.leadSearch.draftEstimate); },
    });
}

/**
 * The drafting run that is queued or running, if any. One run goes at a time, so it is the newest; it is read again
 * until it ends, and the objectives then.
 */
export function useRunningDraft(): Search | null {
    const latest = useSearches(1, 1).data?.items[0];
    return latest && latest.kind === "objective_draft" && isRunning(latest) ? latest : null;
}

/** The request that saves an objective as it is, with some of it changed. */
export const objectiveRequest = (o: Objective, change: Partial<ObjectiveRequest> = {}): ObjectiveRequest => ({
    code: o.code, market: o.market, language: o.language, dialect: o.dialect, city: o.city, category: o.category, window: o.window,
    intent: o.intent, brief: o.brief, queries: o.queries, active: o.active, highValue: o.highValue, needsReview: o.needsReview,
    ...change,
});

/**
 * A page address found on the web, as a link only when it is an ordinary web page (http or https): the address is
 * a stranger's, so anything else is shown as text and never opened.
 */
export function webLink(url: string): string | null {
    try {
        const parsed = new URL(url);
        return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
    } catch {
        return null;
    }
}

/** The site a page is on, without "www.": "example.org". */
export function siteOf(url: string): string {
    try {
        return new URL(url).hostname.replace(/^www\./, "");
    } catch {
        return url;
    }
}

/** An amount the API worked out, in US dollars to the cent: $9.43. */
export const usd = (amount: number) => money.exact(amount, "USD", { cents: true, twoDecimals: true });

export const LEAD_LABEL: Record<LeadLabel, { label: string; badge: string; hint: string }> = {
    qualified_explicit: { label: "Qualified", badge: "badge badge-active", hint: "The page asks for the work: a tender, or a call for consultants." },
    qualified_indirect: { label: "Qualified, indirect", badge: "badge badge-active", hint: "The page shows a project that will need the work." },
    prospect_only: { label: "Prospect", badge: "badge badge-new", hint: "An organisation that may need the work, with no project named." },
    expired: { label: "Expired", badge: "badge badge-archived", hint: "Its deadline has passed." },
    irrelevant: { label: "Irrelevant", badge: "badge badge-archived", hint: "The page isn't about work the company does." },
    unverifiable: { label: "Unverifiable", badge: "badge badge-hold", hint: "The page couldn't be read, or nothing on it backs the lead." },
    fabricated: { label: "Fabricated", badge: "badge badge-removed", hint: "What was found isn't on the page." },
};

export const LEAD_STATUS: Record<LeadStatus, { label: string; badge: string }> = {
    new: { label: "New", badge: "badge badge-new" },
    shortlisted: { label: "Shortlisted", badge: "badge badge-active" },
    dismissed: { label: "Dismissed", badge: "badge badge-archived" },
};

export const LEAD_STAGE: Record<LeadStage, string> = {
    idea: "Idea", planning: "Planning", permit: "Permit", tender: "Tender", construction: "Construction", completed: "Completed", unknown: "Unknown",
};

export const LEAD_INTENT: Record<LeadIntent, string> = {
    explicit: "Asks for the work", indirect: "A project that will need it", prospect: "May need it", none: "None",
};

export const LEAD_SERVICE: Record<LeadService, string> = {
    architecture: "Architecture", interior: "Interior design", landscape: "Landscape", construction: "Construction",
    supervision: "Supervision", renovation: "Renovation", consultancy: "Consultancy", other: "Other",
};

export const LANGUAGES: Record<string, string> = { ar: "Arabic", fr: "French", en: "English" };
export const languageName = (code: string | null | undefined) => (code ? LANGUAGES[code] ?? code : "–");

/** A market in a language, as the drafting choices name it: "Oman, English". */
export const pairName = (marketName: string, language: string) => `${marketName}, ${languageName(language)}`;

export const RUN_KIND: Record<SearchKind, string> = { search: "Search", deeper_look: "Deeper look", objective_draft: "Objective drafts" };

/** The lead's fields its quotes can back, in the order the lead page shows them. */
export const EVIDENCE_FIELDS: { field: string; label: string }[] = [
    { field: "organisation", label: "Organisation" },
    { field: "description", label: "What is wanted" },
    { field: "service", label: "Service" },
    { field: "stage", label: "Stage" },
    { field: "intent", label: "Intent" },
    { field: "market", label: "Market" },
    { field: "city", label: "City" },
    { field: "published_date", label: "Published" },
    { field: "deadline", label: "Deadline" },
];

export const SEARCH_STATUS: Record<SearchStatus, { label: string; badge: string; icon: IconName }> = {
    queued: { label: "Queued", badge: "badge badge-new", icon: "clock" },
    running: { label: "Running", badge: "badge badge-live", icon: "refresh" },
    completed: { label: "Completed", badge: "badge badge-active", icon: "checkCircle" },
    failed: { label: "Failed", badge: "badge badge-removed", icon: "alert" },
    cancelled: { label: "Cancelled", badge: "badge badge-archived", icon: "x" },
    interrupted: { label: "Interrupted", badge: "badge badge-hold", icon: "alert" },
};

export const STOP_REASON: Record<StopReason, string> = {
    search_cap: "It reached the search's cap and kept what it had found.",
    month_cap: "It reached the month's cap and kept what it had found.",
    provider_unavailable: "A provider couldn't be reached three times in a row.",
    provider_refused: "A provider refused it: a key or the credit needs looking at.",
};

/** Why a search can't start now, for the estimate's blocker (the code it would be refused with). */
export const BLOCKER: Record<string, string> = {
    lead_search_busy: "A search, deeper look or drafting is already running. One runs at a time.",
    lead_search_over_cap: "Its estimate is above what it may spend: the search's cap, or what is left of the month's.",
    research_not_configured: "The search providers aren't set up on the server yet.",
};

/** Why drafting can't start now, for its estimate's blocker. */
export const DRAFT_BLOCKER: Record<string, string> = {
    ...BLOCKER,
    lead_search_over_cap: "What it could cost is more than is left of the month's cap.",
    research_not_configured: "Claude isn't set up on the server for Lead Search yet.",
};
