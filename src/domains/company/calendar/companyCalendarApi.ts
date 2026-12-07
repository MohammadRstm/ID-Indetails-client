import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type CalendarYear = Schemas["CompanyCalendarYearResponse"];
export type CalendarDay = Schemas["CompanyCalendarDayResponse"];
export type CalendarProject = Schemas["CompanyCalendarProjectResponse"];

/** The years the calendar goes back to (CompanyCalendarService.MinYear), and forward to: next year. */
export const CALENDAR_FIRST_YEAR = 2000;

/** Each day of the year with Design work: its minutes and how many people logged them (company:view). */
export function useCalendarYear(year: number) {
    return useQuery({
        queryKey: keys.work.companyYear(year),
        queryFn: async () => (await http.get<CalendarYear>("/company/calendar", { params: { year } })).data,
        staleTime: 60_000,
    });
}

/** One day's Design work by project, person and department, with every entry's times (company:view). */
export function useCalendarDay(day: string | null) {
    return useQuery({
        queryKey: keys.work.companyDay(day ?? ""),
        queryFn: async () => (await http.get<CalendarDay>(`/company/calendar/days/${day}`)).data,
        enabled: day != null,
        placeholderData: keepPreviousData,
    });
}

/**
 * The shade (0 to 4) of a day's minutes against the year's busiest day: a quarter of it or less is the lightest
 * green, the busiest days the darkest. No work is 0.
 */
export function shadeOf(minutes: number, busiest: number): number {
    if (!minutes || !busiest) return 0;
    return Math.min(4, Math.max(1, Math.ceil((minutes / busiest) * 4)));
}
