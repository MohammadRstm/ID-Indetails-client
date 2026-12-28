import type { Schemas } from "@/api/types";
import { addDays, addMonths, dayKey, daysBetween, MONTHS } from "@/shared/format/time";
import type { SiteProgress, SiteWorkItem } from "./siteProgressApi";

type State = Schemas["WorkItemState"];

/** How a work type is doing: its word, its badge, and the colour its bar is filled in. */
export const ITEM_STATE: Record<State, { label: string; badge: string; bar: string }> = {
    not_started: { label: "Not started", badge: "", bar: "" },
    on_track: { label: "On track", badge: "badge-active", bar: "" },
    behind: { label: "Behind plan", badge: "badge-hold", bar: "warn" },
    late: { label: "Late", badge: "pill-neg", bar: "late" },
    done: { label: "Done", badge: "badge-completed", bar: "ok" },
};

/** "3 days left", "due today", "2 days late". */
export function daysText(daysLeft: number): string {
    if (daysLeft === 0) return "due today";
    const days = Math.abs(daysLeft);
    return `${days} ${days === 1 ? "day" : "days"} ${daysLeft < 0 ? "late" : "left"}`;
}

/** A weight, a fraction, as a percentage: 0.3333 is "33.33%". */
export const weightText = (weight: number) => `${Number((weight * 100).toFixed(2))}%`;

/** 100% split equally to two decimals, what rounding leaves going to the first ones: 33.34, 33.33, 33.33. */
export function equalPercents(count: number): number[] {
    const each = Math.floor(10_000 / count), left = 10_000 - each * count;
    return Array.from({ length: count }, (_, i) => (each + (i < left ? 1 : 0)) / 100);
}

/** The days a site's timeline covers, the first and the last included. */
export type Span = { from: string; to: string };

/** The day a work type's bar starts on: when it counts from or, while nobody knows, the site's own start. */
export const barStart = (site: SiteProgress, item: SiteWorkItem) => item.startedOn ?? site.startDate;

/** From the site's start to its last deadline, or to today once that has passed. */
export function spanOf(site: SiteProgress, today: string): Span {
    const starts = [site.startDate, ...site.items.map((i) => barStart(site, i))].sort();
    const ends = [today, ...(site.deadline ? [site.deadline] : []), ...site.items.map((i) => i.deadline)].sort();
    return { from: starts[0], to: ends[ends.length - 1] };
}

/** Where a day begins on the timeline, in percent of its width. */
export function placeOf(span: Span, day: string): number {
    const at = (daysBetween(span.from, day) / (daysBetween(span.from, span.to) + 1)) * 100;
    return Math.min(100, Math.max(0, at));
}

/** A bar over some days, both included, in percent of the width. */
export function barOf(span: Span, from: string, to: string): { left: number; width: number } {
    const left = placeOf(span, from);
    return { left, width: Math.max(0.5, placeOf(span, addDays(to, 1)) - left) };
}

/** The months that begin on the timeline, thinned to about one per 70 pixels; January, and the first, with their year. */
export function monthTicks(span: Span, width: number): { day: string; label: string }[] {
    const firsts: string[] = [];
    for (let m = span.from.slice(0, 7); `${m}-01` <= span.to; m = addMonths(m, 1)) if (`${m}-01` >= span.from) firsts.push(`${m}-01`);
    // a few days inside one month: that month, where the timeline begins
    if (!firsts.length) firsts.push(span.from);
    const every = Math.max(1, Math.ceil(firsts.length / Math.max(2, Math.floor(width / 70))));
    return firsts.filter((_, i) => i % every === 0).map((day, i) => {
        const [year, month] = day.split("-").map(Number);
        return { day, label: `${MONTHS[month - 1]}${month === 1 || i === 0 ? ` ${year}` : ""}` };
    });
}

/**
 * The whole site's progress over time as an SVG path in a 100 by 100 box: flat until the day it changed, and as it is
 * now up to the last day given.
 */
export function overallPath(points: Schemas["ProgressPointResponse"][], span: Span, until: string): string {
    if (!points.length) return "";
    const at = (n: number) => Number(n.toFixed(2));
    const steps = points.map((p, i) => {
        const x = at(placeOf(span, dayKey(p.at))), y = 100 - p.progressPct;
        return i ? `H${x}V${y}` : `M${x} ${y}`;
    });
    return `${steps.join("")}H${at(placeOf(span, until))}`;
}
