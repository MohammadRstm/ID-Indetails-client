import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/api/http";
import type { Schemas } from "@/api/types";

export type CashYear = Schemas["CompanyCashYearResponse"];
export type CashAdjustment = Schemas["CompanyCashAdjustmentResponse"];

/** The cash book starts here (the API says so too, as firstYear). */
export const CASH_FIRST_YEAR = 2027;

const key = (year: number) => ["company-cash", year] as const;

/** A year of the company's cash book: its opening and the money put in or taken out by hand (Settings › Finance). */
export function useCashYear(year: number, enabled = true) {
    return useQuery({
        queryKey: key(year),
        queryFn: async () => (await http.get<CashYear>(`/company/cash/${year}`)).data,
        enabled,
    });
}

function useStore() {
    const queryClient = useQueryClient();
    // a later year starts with this one's closing balance, so every year is read again
    return (saved: CashYear) => {
        queryClient.setQueryData(key(saved.year), saved);
        void queryClient.invalidateQueries({ queryKey: ["company-cash"] });
    };
}

export function useSetCashOpening(year: number) {
    const store = useStore();
    return useMutation({
        mutationFn: async (body: { amount: number; reason: string }) => (await http.put<CashYear>(`/company/cash/${year}/opening`, body)).data,
        onSuccess: store,
    });
}

export function useAddCashAdjustment() {
    const store = useStore();
    return useMutation({
        mutationFn: async (body: { day: string; amount: number; reason: string }) => (await http.post<CashYear>("/company/cash/adjustments", body)).data,
        onSuccess: store,
    });
}

export function useRemoveCashAdjustment() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (id: number) => { await http.delete(`/company/cash/adjustments/${id}`); },
        onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ["company-cash"] }); },
    });
}
