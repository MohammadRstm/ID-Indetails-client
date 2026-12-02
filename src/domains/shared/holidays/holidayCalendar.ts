import { addDays, addMonths, daysBetween, startOfWeek } from "@/shared/format/time";

/** The days a month grid shows: whole weeks from the one the 1st falls in to the one the last day falls in. */
export function monthGrid(month: string): string[] {
    const first = `${month}-01`;
    const last = addDays(`${addMonths(month, 1)}-01`, -1);
    const start = startOfWeek(first);
    return Array.from({ length: Math.ceil((daysBetween(start, last) + 1) / 7) * 7 }, (_, i) => addDays(start, i));
}
