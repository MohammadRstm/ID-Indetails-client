import { useMutation, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type ProjectType = Schemas["ProjectTypeResponse"];
export type ProjectTypeRef = Schemas["ProjectTypeRefResponse"];

/** The longest a project type's name can be: the API's limit. */
export const PROJECT_TYPE_NAME_MAX = 60;

/**
 * The company's project types in their order (Villa, Apartment building…), for the project form's select. The archived
 * ones are only listed for whoever manages the company's settings and asks for them, to restore.
 */
export function useProjectTypes(includeArchived = false, enabled = true) {
    return useQuery({
        queryKey: keys.projectTypes.list(includeArchived),
        queryFn: async () => (await http.get<ProjectType[]>("/project-types", { params: includeArchived ? { includeArchived: true } : undefined })).data,
        enabled,
    });
}

/** A renamed type shows under its new name on every project, and in the mark on the Ads page. */
function useInvalidateTypes() {
    const invalidate = useInvalidate();
    return () => { void invalidate(keys.projectTypes.all, keys.projects.all, keys.social.ads.suggestions); };
}

/** Adds a type (no id) or renames one. A name already in use comes back as project_type_taken. */
export function useSaveProjectType() {
    const onSuccess = useInvalidateTypes();
    return useMutation({
        mutationFn: async ({ id, name }: { id: number | null; name: string }) =>
            (id == null ? await http.post<ProjectType>("/project-types", { name }) : await http.put<ProjectType>(`/project-types/${id}`, { name })).data,
        onSuccess,
    });
}

/** Archives a type so it can't be picked any more, or restores it; the projects that have it keep it. */
export function useArchiveProjectType() {
    const onSuccess = useInvalidateTypes();
    return useMutation({
        mutationFn: async ({ id, archive }: { id: number; archive: boolean }) =>
            (await http.post<ProjectType>(`/project-types/${id}/${archive ? "archive" : "restore"}`)).data,
        onSuccess,
    });
}

/** Deletes a type no project has; one in use comes back as project_type_in_use. */
export function useDeleteProjectType() {
    const onSuccess = useInvalidateTypes();
    return useMutation({
        mutationFn: async (id: number) => { await http.delete(`/project-types/${id}`); },
        onSuccess,
    });
}

/** Sets the order of the types from the ids, first to last. A list that changed meanwhile comes back as project_type_order_stale. */
export function useReorderProjectTypes() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (ids: number[]) => { await http.put("/project-types/order", { ids }); },
        onSettled: () => { void invalidate(keys.projectTypes.all); },
    });
}

/** A project's area in m², with commas and up to two decimals: "1,250.5 m²". */
export const fmtArea = (m2: number) => `${m2.toLocaleString("en-US", { maximumFractionDigits: 2 })} m²`;
