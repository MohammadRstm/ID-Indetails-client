import { useMutation, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type WorkType = Schemas["WorkTypeResponse"];
export type SiteProgress = Schemas["SiteProgressResponse"];
export type SiteWorkItem = Schemas["SiteWorkItemResponse"];
export type WorkItemReport = Schemas["WorkItemReportResponse"];
export type SiteWorkItems = Schemas["SetSiteWorkItemsRequest"];

/** The kinds of work a site may have, in their order. The archived ones are only for whoever keeps the list (site_progress:manage). */
export function useWorkTypes(includeArchived = false) {
    return useQuery({
        queryKey: keys.workTypes.list(includeArchived),
        queryFn: async () => (await http.get<WorkType[]>("/work-types", { params: includeArchived ? { includeArchived: true } : undefined })).data,
    });
}

/** A site's work types with their dates and how far along each is, for everyone who sees the site. */
export function useSiteProgress(projectId: number, enabled = true) {
    return useQuery({
        queryKey: keys.projects.workItems(projectId),
        queryFn: async () => (await http.get<SiteProgress>(`/projects/${projectId}/work-items`)).data,
        enabled,
    });
}

/** Every percentage said for a site's work types, oldest first, and how the whole site moved: who and when, never anyone's hours. */
export function useSiteProgressHistory(projectId: number) {
    return useQuery({
        queryKey: keys.projects.workItemHistory(projectId),
        queryFn: async () => (await http.get<Schemas["SiteProgressHistoryResponse"]>(`/projects/${projectId}/work-items/history`)).data,
    });
}

/** The site's progress follows its work types, so every page showing it loads again. */
function useProgressChanged() {
    const invalidate = useInvalidate();
    return () => { void invalidate(keys.projects.all, keys.workTypes.all, keys.activity.all, keys.dashboard.all); };
}

/** Sets a site's deadline and all of its work types (its owner, or site_progress:manage): one left out is taken off the site. */
export function useSetWorkItems(projectId: number) {
    const onSuccess = useProgressChanged();
    return useMutation({
        mutationFn: async (body: SiteWorkItems) => (await http.put<SiteProgress>(`/projects/${projectId}/work-items`, body)).data,
        onSuccess,
    });
}

/** Corrects how far along one work type is, with the reason. */
export function useCorrectWorkItem(projectId: number) {
    const onSuccess = useProgressChanged();
    return useMutation({
        mutationFn: async ({ itemId, ...body }: Schemas["CorrectWorkItemRequest"] & { itemId: number }) =>
            (await http.post<SiteProgress>(`/projects/${projectId}/work-items/${itemId}/progress`, body)).data,
        onSuccess,
    });
}
