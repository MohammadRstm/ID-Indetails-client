import { useMutation, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Schemas } from "@/api/types";

/*
 * A Design project's CPM, Construction Progress Monitoring (boa:manage): the CEO's dated record for the client
 * of what they asked for, what was issued, meetings and their comments. GET/POST /api/projects/{id}/boa, PUT/DELETE …/boa/{entryId}, downloads …/boa/pdf and
 * …/boa/xlsx.
 */

export type BoaEntry = Schemas["BoaEntryResponse"];
export type Boa = Schemas["BoaResponse"];
export type SaveBoaEntry = Schemas["SaveBoaEntryRequest"];

export const boaPath = (projectId: number) => `/projects/${projectId}/boa`;

export function useBoa(projectId: number) {
    return useQuery({
        queryKey: keys.boa.project(projectId),
        queryFn: async () => (await http.get<Boa>(boaPath(projectId))).data,
    });
}

export function useAddBoaEntry(projectId: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: SaveBoaEntry) => (await http.post<BoaEntry>(boaPath(projectId), body)).data,
        onSuccess: () => { void invalidate(keys.boa.project(projectId)); },
    });
}

export function useUpdateBoaEntry(projectId: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async ({ id, body }: { id: number; body: SaveBoaEntry }) => (await http.put<BoaEntry>(`${boaPath(projectId)}/${id}`, body)).data,
        onSuccess: () => { void invalidate(keys.boa.project(projectId)); },
    });
}

export function useDeleteBoaEntry(projectId: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (id: number) => { await http.delete(`${boaPath(projectId)}/${id}`); },
        onSuccess: () => { void invalidate(keys.boa.project(projectId)); },
    });
}
