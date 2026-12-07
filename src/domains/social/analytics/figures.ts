import { addDays, companyToday, fmtNumber } from "@/shared/format/time";

/** A figure the platform gave, or a dash when it didn't: never 0 for a figure nobody reported. */
export const fmtFigure = (value: number | null | undefined) => (value == null ? "–" : fmtNumber(value));

/** A change in followers with its sign ("+12", "−3"), or nothing when the API has none. */
export function fmtChange(change: number | null | undefined): string {
    if (change == null) return "";
    return change > 0 ? `+${fmtNumber(change)}` : change < 0 ? `−${fmtNumber(-change)}` : "0";
}

export type RangeKey = "7d" | "30d" | "90d" | "custom";

export const PRESETS: { value: Exclude<RangeKey, "custom">; label: string; days: number }[] = [
    { value: "7d", label: "7 days", days: 7 },
    { value: "30d", label: "30 days", days: 30 },
    { value: "90d", label: "90 days", days: 90 },
];

/** The last few days ending today: the figures are read once a day, so today already has its posts. */
export function presetRange(days: number, today = companyToday()) {
    return { from: addDays(today, -(days - 1)), to: today };
}
