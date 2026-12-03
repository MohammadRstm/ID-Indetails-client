import { addDays, addMonths, daysBetween, startOfWeek } from "@/shared/format/time";
import type { CalendarPost } from "./calendarApi";

export type CalendarView = "month" | "week" | "grid";

/** The days a month's grid shows, whole weeks from the week of its first day to the week of its last. */
export function monthDays(month: string): string[] {
    const first = `${month}-01`;
    const last = addDays(`${addMonths(month, 1)}-01`, -1);
    const start = startOfWeek(first);
    return Array.from({ length: Math.ceil((daysBetween(start, last) + 1) / 7) * 7 }, (_, i) => addDays(start, i));
}

/** The seven days of the week a day falls in. */
export function weekDays(day: string): string[] {
    const start = startOfWeek(day);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** The posts by the company day the API placed them on, each day's in the order of their times. */
export function byDay(items: CalendarPost[]): Map<string, CalendarPost[]> {
    const days = new Map<string, CalendarPost[]>();
    for (const item of [...items].sort((a, b) => a.time.localeCompare(b.time) || a.id - b.id)) {
        days.set(item.day, [...(days.get(item.day) ?? []), item]);
    }
    return days;
}

/** A post that is on its way out or waits for someone: what a week "has planned". */
const plans = (item: CalendarPost) => item.status === "scheduled" || item.status === "awaiting_approval";

/**
 * The weeks of a month from today onward (within the month) with no post scheduled or awaiting approval, by their
 * first day: the gaps in what is planned. Past weeks are never gaps.
 */
export function emptyWeeks(days: string[], month: string, today: string, items: CalendarPost[]): Set<string> {
    const planned = new Set(items.filter(plans).map((item) => item.day));
    const empty = new Set<string>();
    for (let i = 0; i < days.length; i += 7) {
        const week = days.slice(i, i + 7);
        const inMonth = week.some((d) => d.startsWith(month));
        if (inMonth && week[6] >= today && !week.some((d) => planned.has(d))) empty.add(week[0]);
    }
    return empty;
}
