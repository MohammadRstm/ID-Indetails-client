import { useMutation, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Schemas } from "@/api/types";
import useDebounce from "@/shared/hooks/useDebounce";

/*
 * Logged hours a super admin refused (work_entry:refuse): they count nowhere, and can't be logged again unless a super
 * admin lets the person.
 */

/** Refused time, as it was logged. */
export type RefusedHours = Schemas["RefusedHoursResponse"];
/** Parts of one log, with the log's times as they were on screen. */
export type RefusedLog = Schemas["RefusedLogRequest"];
export type RefusalBody = Schemas["RefusalPreviewRequest"];
/** What counts that day and the month's short hours and pay; pay only with salary:view. */
export type RefusalPreview = Schemas["RefusalPreviewResponse"];

/** Refused hours from one day to another (a year at most): someone's, or the person's own when `userId` is null. */
export function useRefusedHours(userId: number | null, from: string, to: string, enabled = true) {
    const params = userId == null ? { from, to } : { userId, from, to };
    return useQuery({
        queryKey: [...keys.work.all, "refusals", params],
        queryFn: async () => (await http.get<RefusedHours[]>("/work-entries/refusals", { params })).data,
        enabled,
    });
}

/**
 * What refusing these hours would do, asked once the choice stops changing for a moment. The API works it out.
 * `data` is only ever for what is on screen now.
 */
export function useRefusalPreview(body: RefusalBody | null) {
    // a string, so the debounce compares values, not a new object each render
    const key = body ? JSON.stringify(body) : "";
    const settled = useDebounce({ value: key, debounceTimeMs: 250 });
    const query = useQuery({
        queryKey: ["refusal-preview", settled],
        queryFn: async () => (await http.post<RefusalPreview>("/work-entries/refusals/preview", JSON.parse(settled))).data,
        enabled: settled !== "",
        retry: false,
        // asked again each time: the figures move with anything else about the month
        gcTime: 0,
    });
    const current = key !== "" && settled === key;
    return { data: current ? query.data : undefined, error: current ? query.error : null, loading: key !== "" && (!current || query.isFetching) };
}

/** Refused hours move every total built on work: the day, projects, money, pay and the person's own pages. */
function useHoursChanged() {
    const invalidate = useInvalidate();
    return () => {
        void invalidate(keys.work.all, keys.employees.all, keys.projects.all, keys.clients.all, keys.activity.all, keys.dashboard.all, keys.finance.all, ["company"]);
    };
}

export function useRefuseHours() {
    const changed = useHoursChanged();
    return useMutation({
        mutationFn: async (body: Schemas["RefuseHoursRequest"]) =>
            (await http.post<RefusedHours[]>("/work-entries/refusals", body)).data,
        onSuccess: changed,
    });
}

/** The refused time counts again. */
export function useUndoRefusal() {
    const changed = useHoursChanged();
    return useMutation({
        mutationFn: async (id: number) => { await http.delete(`/work-entries/refusals/${id}`); },
        onSuccess: changed,
    });
}

/** Lets the person log a day's refused time again. */
export function useOpenRefusedDay() {
    const changed = useHoursChanged();
    return useMutation({
        mutationFn: async (body: Schemas["OpenRefusedDayRequest"]) => (await http.post<RefusedHours[]>("/work-entries/refusals/open", body)).data,
        onSuccess: changed,
    });
}
