import { useMutation, type QueryKey } from "@tanstack/react-query";
import { http } from "@/api/http";
import { useInvalidate } from "@/api/keys";

/** One type on a list kept in Settings: a project type, or a site's work type. */
export type ListedType = { id: number; name: string; archived: boolean; inUse: boolean };

/** Where the API keeps a list of types, its own queries, and what else shows its names. */
export type TypeList = { path: string; listKey: QueryKey; shownIn: QueryKey[] };

/** The longest a type's name can be: the API's limit, for both lists. */
export const TYPE_NAME_MAX = 60;

/** A renamed type shows under its new name wherever it is used. */
function useRefresh({ listKey, shownIn }: TypeList) {
    const invalidate = useInvalidate();
    return () => { void invalidate(listKey, ...shownIn); };
}

/** Adds a type (no id) or renames one. A name already in use comes back as a conflict. */
export function useSaveType(list: TypeList) {
    const onSuccess = useRefresh(list);
    return useMutation({
        mutationFn: async ({ id, name }: { id: number | null; name: string }) => {
            if (id == null) await http.post(list.path, { name });
            else await http.put(`${list.path}/${id}`, { name });
        },
        onSuccess,
    });
}

/** Archives a type so it can't be picked any more, or restores it; whatever has it keeps it. */
export function useArchiveType(list: TypeList) {
    const onSuccess = useRefresh(list);
    return useMutation({
        mutationFn: async ({ id, archive }: { id: number; archive: boolean }) => { await http.post(`${list.path}/${id}/${archive ? "archive" : "restore"}`); },
        onSuccess,
    });
}

/** Deletes a type nothing has; the API refuses one in use. */
export function useDeleteType(list: TypeList) {
    const onSuccess = useRefresh(list);
    return useMutation({
        mutationFn: async (id: number) => { await http.delete(`${list.path}/${id}`); },
        onSuccess,
    });
}

/** Sets the order of the types from the ids, first to last. The API refuses a list that changed meanwhile. */
export function useReorderTypes(list: TypeList) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (ids: number[]) => { await http.put(`${list.path}/order`, { ids }); },
        onSettled: () => { void invalidate(list.listKey); },
    });
}
