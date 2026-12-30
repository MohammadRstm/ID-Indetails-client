import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";

/** A sensitive change asked for in Claude or ChatGPT, as its card there shows it. */
export type ConnectorChange = Schemas["ConnectorChangeResponse"];
/** An app the person connected. */
export type ConnectorConnection = Schemas["ConnectorConnectionResponse"];
export type ConnectAnswer = Schemas["AllowConnectorAppRequest"];

/** The app asking to connect, by the id it came with. */
export function useConnectorApp(clientId: string, enabled: boolean) {
    return useQuery({
        queryKey: keys.connector.app(clientId),
        queryFn: async () => (await http.get<Schemas["ConnectorAppResponse"]>("/connector/app", { params: { clientId } })).data,
        enabled,
    });
}

/** The person's yes or no to the app; the API answers with where their browser goes next. */
export function useAnswerApp() {
    return useMutation({
        mutationFn: async (answer: ConnectAnswer) => (await http.post<Schemas["ConnectorAnswerResponse"]>("/connector/answer", answer)).data,
    });
}

export function useConnections() {
    return useQuery({
        queryKey: keys.connector.connections,
        queryFn: async () => (await http.get<ConnectorConnection[]>("/connector/connections")).data,
    });
}

export function useDisconnect() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (id: string) => { await http.delete(`/connector/connections/${id}`); },
        onSettled: () => queryClient.invalidateQueries({ queryKey: keys.connector.connections }),
    });
}

export function useConnectorChange(id: string) {
    return useQuery({
        queryKey: keys.connector.change(id),
        queryFn: async () => (await http.get<ConnectorChange>(`/connector/changes/${id}`)).data,
    });
}

/** Confirms or drops the change. The answer is the change as it now stands, whatever came of it. */
export function useDecideChange(id: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (decision: "confirm" | "cancel") => (await http.post<ConnectorChange>(`/connector/changes/${id}/${decision}`)).data,
        onSuccess: (change) => {
            queryClient.setQueryData(keys.connector.change(id), change);
            // what it changed may be on any page; the change itself keeps this answer, which says where the result is
            void queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== keys.connector.all[0] });
        },
    });
}
