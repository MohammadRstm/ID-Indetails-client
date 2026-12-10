import { useMutation, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Schemas } from "@/api/types";
import { fmtMinutes } from "@/shared/format/time";

export type Holiday = Schemas["HolidayResponse"];

/** A holiday day that starts at an hour: its minute after midnight. */
export type HolidayStart = Schemas["HolidayStartResponse"];

/** Start times are on the quarter hour (HolidayRules.StartStep). */
export const HOLIDAY_START_STEP = 15;

/** The start times offered: every quarter hour from 6 AM to 10 PM. */
export const HOLIDAY_START_CHOICES = Array.from({ length: (22 - 6) * 4 + 1 }, (_, i) => 6 * 60 + i * HOLIDAY_START_STEP);

/** The minute a holiday starts on a day, when it starts at an hour; undefined for a whole day. */
export function holidayStartOn(holiday: Holiday | undefined, day: string): number | undefined {
    return holiday?.starts?.find((s) => s.day === day)?.minute;
}

/** "from 1:00 PM" for a day that starts at an hour, nothing for a whole day. */
export function holidayFromLabel(holiday: Holiday | undefined, day: string): string | undefined {
    const start = holidayStartOn(holiday, day);
    return start == null ? undefined : `from ${fmtMinutes(start)}`;
}

/** What a holiday's name may hold, as the API keeps it (HolidayRules.MaxNameLength). */
export const HOLIDAY_NAME_MAX = 100;

/** The most days one holiday covers (HolidayRules.MaxDays). */
export const HOLIDAY_DAYS_MAX = 31;

/** The first day a holiday can cover (HolidayRules.FirstDay): the first month with an overtime threshold. */
export const HOLIDAY_FIRST_DAY = "2026-11-01";

/** The company holidays with a day in the year, first day first. */
export function useHolidays(year: number) {
    return useQuery({
        queryKey: keys.holidays.year(year),
        queryFn: async () => (await http.get<Holiday[]>("/holidays", { params: { year } })).data,
        staleTime: 5 * 60_000,
    });
}

/** Each holiday day of these holidays, with its holiday. */
export function holidayDays(holidays: Holiday[] | undefined): Map<string, Holiday> {
    return new Map((holidays ?? []).flatMap((h) => h.days.map((d) => [d, h] as const)));
}

/** How many people already logged hours on these days, which a holiday turns into overtime (super admins). */
export function useHolidayHours(days: string[]) {
    const sorted = [...days].sort();
    return useQuery({
        queryKey: keys.holidays.hours(sorted.join(",")),
        queryFn: async () => (await http.get<Schemas["HolidayHoursResponse"]>("/holidays/hours", {
            params: { days: sorted },
        })).data,
        enabled: sorted.length > 0,
    });
}

/** A holiday changes pay, the hours owed, time off's days and everyone's day. */
function useInvalidateHolidays() {
    const invalidate = useInvalidate();
    return () => { void invalidate(keys.holidays.all, keys.work.all, keys.timeOff.all, ["company", "salaries"]); };
}

export function useSaveHoliday() {
    const done = useInvalidateHolidays();
    return useMutation({
        mutationFn: async ({ id, starts, ...rest }: { id?: number; name: string; days: string[]; starts?: HolidayStart[] }) => {
            // a holiday of whole days sends no starts
            const body = starts?.length ? { ...rest, starts } : rest;
            return (id == null ? await http.post<Holiday>("/holidays", body) : await http.put<Holiday>(`/holidays/${id}`, body)).data;
        },
        onSuccess: done,
    });
}

export function useRemoveHoliday() {
    const done = useInvalidateHolidays();
    return useMutation({
        mutationFn: async (id: number) => { await http.delete(`/holidays/${id}`); },
        onSuccess: done,
    });
}
