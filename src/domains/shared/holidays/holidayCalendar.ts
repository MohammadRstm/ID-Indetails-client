import { addDays, addMonths, daysBetween, fmtDate, fmtDayDate, startOfWeek } from "@/shared/format/time";
import { HOLIDAY_FIRST_DAY } from "./holidaysApi";

/** The days a month grid shows: whole weeks from the one the 1st falls in to the one the last day falls in. */
export function monthGrid(month: string): string[] {
    const first = `${month}-01`;
    const last = addDays(`${addMonths(month, 1)}-01`, -1);
    const start = startOfWeek(first);
    return Array.from({ length: Math.ceil((daysBetween(start, last) + 1) / 7) * 7 }, (_, i) => addDays(start, i));
}

/** A holiday's days in words: "Sun, Nov 22", or "3 days, May 16 to May 18". */
export function holidayDaysText(days: string[]): string {
    const sorted = [...days].sort();
    if (sorted.length === 0) return "";
    return sorted.length === 1 ? fmtDayDate(sorted[0]) : `${sorted.length} days, ${fmtDate(sorted[0])} to ${fmtDate(sorted[sorted.length - 1])}`;
}

/** A month key ("2027-05") a link names, or null when it names none. */
export function linkedMonth(value: string | null): string | null {
    return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null;
}

/** The months of a year a holiday can be added in (from HOLIDAY_FIRST_DAY), "yyyy-MM". */
export function holidayMonths(year: number): string[] {
    return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).filter((m) => m >= HOLIDAY_FIRST_DAY.slice(0, 7));
}
