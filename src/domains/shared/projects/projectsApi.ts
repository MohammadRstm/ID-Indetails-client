import { keepPreviousData, useMutation, useQueries, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Paged, Schemas } from "@/api/types";

export type ProjectSummary = Schemas["ProjectSummaryResponse"];
export type Project = Schemas["ProjectResponse"];
export type ProjectStatus = Schemas["ProjectStatus"];
export type ProjectSort = Schemas["ProjectSort"];
export type ProjectTotals = Schemas["ProjectListTotalsResponse"];
/** What became of what a client still owed when its project was completed: excused (a discount) or written off (lost). */
export type OwedSettlement = Schemas["OwedSettlement"];

export type ProjectListParams = {
    domain: string;
    search?: string;
    status?: ProjectStatus;
    clientId?: number;
    billingType?: "client" | "internal";
    ownerId?: number;
    year?: number;
    quarter?: number;
    /** Leaves archived projects out when no status is asked for: the list's "All". */
    excludeArchived?: boolean;
    /** Only projects the client still owes money on (needs financial:view). */
    owing?: boolean;
    sort?: ProjectSort;
    page?: number;
    pageSize?: number;
};

/** Leaves out the filters that aren't set, so equal filters share a cache entry. */
function clean<T extends object>(params: T): Partial<T> {
    return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "" && v !== null)) as Partial<T>;
}

export function useProjects(params: ProjectListParams, enabled = true) {
    const p = clean(params);
    return useQuery({
        queryKey: keys.projects.list(p),
        queryFn: async () => (await http.get<Paged<ProjectSummary>>("/projects", { params: p })).data,
        placeholderData: keepPreviousData,
        enabled,
    });
}

/** The list's header money: the same filters, paging aside. Needs financial:view. */
export function useProjectTotals(params: ProjectListParams, enabled: boolean) {
    const p = clean({ ...params, page: undefined, pageSize: undefined, sort: undefined });
    return useQuery({
        queryKey: keys.projects.totals(p),
        queryFn: async () => (await http.get<ProjectTotals>("/projects/totals", { params: p })).data,
        enabled,
        placeholderData: keepPreviousData,
    });
}

const STATUSES: (ProjectStatus | "all")[] = ["all", "active", "hold", "completed", "archived"];

/** How many of the domain's projects are in each status, for the filter chips. */
export function useProjectStatusCounts(domain: string) {
    const results = useQueries({
        queries: STATUSES.map((status) => ({
            queryKey: [...keys.projects.counts(domain), status],
            queryFn: async () => (await http.get<Paged<ProjectSummary>>("/projects", {
                // "All" leaves the archived projects out, as the list does
                params: clean(status === "all" ? { domain, excludeArchived: true, page: 1, pageSize: 1 } : { domain, status, page: 1, pageSize: 1 }),
            })).data.totalCount,
            staleTime: 60_000,
        })),
    });
    return Object.fromEntries(STATUSES.map((s, i) => [s, results[i].data])) as Record<ProjectStatus | "all", number | undefined>;
}

/** One project; an id that isn't a number never reaches the API. */
export function useProject(id: number) {
    return useQuery({
        queryKey: keys.projects.detail(id),
        queryFn: async () => (await http.get<Project>(`/projects/${id}`)).data,
        enabled: Number.isInteger(id) && id > 0,
    });
}

/**
 * The code a new project of the domain would get now, and the project that already has the code being typed
 * (`check`), if any: not the one being edited (`projectId`). Needs project:create or project:edit.
 */
export function useNextProjectCode(domain: string, check: string, projectId: number | null = null) {
    return useQuery({
        queryKey: keys.projects.nextCode(domain, check, projectId),
        queryFn: async () => (await http.get<Schemas["NextProjectCodeResponse"]>("/projects/next-code", {
            params: clean({ domain, check, projectId }),
        })).data,
        placeholderData: keepPreviousData,
    });
}

export type CreateProjectBody = Schemas["CreateProjectRequest"];

export function useCreateProject() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: CreateProjectBody) => (await http.post<Project>("/projects", body)).data,
        onSuccess: () => { void invalidate(keys.projects.all, keys.clients.all, keys.dashboard.all, keys.activity.all); },
    });
}

export function useUpdateProject(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: Schemas["UpdateProjectRequest"]) => (await http.put<Project>(`/projects/${id}`, body)).data,
        onSuccess: () => { void invalidate(keys.projects.all, keys.activity.all); },
    });
}

export type ProjectColor = Schemas["ProjectColorResponse"];

/** The palette's thirty colours, each with the business's open project that has it (project:create or project:edit). */
export function useProjectColors(domain: string, enabled = true) {
    return useQuery({
        queryKey: keys.projects.colors(domain),
        queryFn: async () => (await http.get<ProjectColor[]>("/projects/colors", { params: { domain } })).data,
        enabled,
    });
}

/** Trades colours with another project of the same business, both at once (project:edit). */
export function useSwapProjectColor(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (otherProjectId: number) => (await http.post<Project>(`/projects/${id}/swap-color`, { otherProjectId })).data,
        onSuccess: () => { void invalidate(keys.projects.all, keys.activity.all); },
    });
}

/** Sets the progress by hand (0–100), which requirements then leave alone, or puts it back to automatic (null) (project:edit). */
export function useSetProjectProgress(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (progressPct: number | null) => (await http.put<Project>(`/projects/${id}/progress`, { progressPct })).data,
        onSuccess: () => { void invalidate(keys.projects.all, keys.activity.all, keys.dashboard.all); },
    });
}

/** Sets the project's own photo from an uploaded file, or takes it off (null), back to its icon tile (project:edit). */
export function useSetProjectPhoto(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (fileId: number | null) =>
            (fileId == null ? await http.delete<Project>(`/projects/${id}/photo`) : await http.put<Project>(`/projects/${id}/photo`, { fileId })).data,
        onSuccess: () => { void invalidate(keys.projects.all, keys.activity.all); },
    });
}

/** A status change the API allows from each status. */
export type StatusAction = "hold" | "resume" | "complete" | "archive" | "reopen";

export const STATUS_ACTIONS: Record<ProjectStatus, StatusAction[]> = {
    active: ["hold", "complete", "archive"],
    hold: ["resume", "complete", "archive"],
    completed: ["archive", "reopen"],
    archived: ["reopen"],
};

/** The action that moves a project from its status to another, if the API allows it. */
export function actionFor(from: ProjectStatus, to: ProjectStatus): StatusAction | null {
    const wanted: Record<ProjectStatus, StatusAction[]> = {
        active: ["resume", "reopen"],
        hold: ["hold"],
        completed: ["complete"],
        archived: ["archive"],
    };
    return STATUS_ACTIONS[from].find((a) => wanted[to].includes(a)) ?? null;
}

/** What deleting an archived project would remove, or why it can't be deleted (project:delete). */
export function useProjectDeletion(id: number) {
    return useQuery({
        queryKey: [...keys.projects.detail(id), "deletion"],
        queryFn: async () => (await http.get<Schemas["ProjectDeletionResponse"]>(`/projects/${id}/deletion`)).data,
        staleTime: 0,
    });
}

/** Deletes an archived project made by mistake, with everything on it: its name, as typed, confirms it. */
export function useDeleteProject(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (title: string) => { await http.delete(`/projects/${id}`, { data: { title } }); },
        onSuccess: () => { void invalidate(keys.projects.all, keys.activity.all, keys.dashboard.all, keys.clients.all, keys.finance.all); },
    });
}

export function useChangeProjectStatus(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        // completing can also keep what a client paid beyond the price ({ keepPaidAhead }), or excuse or write off what
        // they still owe ({ settleOwed })
        mutationFn: async (input: StatusAction | { action: "complete"; keepPaidAhead: boolean; settleOwed?: OwedSettlement }) => {
            const action = typeof input === "string" ? input : input.action;
            const body = typeof input === "string" ? undefined
                : { keepPaidAhead: input.keepPaidAhead, ...(input.settleOwed ? { settleOwed: input.settleOwed } : {}) };
            return (await http.post<Project>(`/projects/${id}/${action}`, body)).data;
        },
        // Completing ticks every open requirement; reopening unticks those again.
        // not awaited: the close-out window's own onSuccess (its toast with Undo) has to run before the project
        // comes back completed and the window goes
        onSuccess: () => { void invalidate(keys.projects.all, keys.requirements.all, keys.activity.all, keys.dashboard.all, keys.clients.all, keys.finance.all); },
    });
}
