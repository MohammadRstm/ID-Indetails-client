import { fmtMinutes, minutesOfDay } from "@/shared/format/time";
import { DAY, MIN_ENTRY, type Span } from "./day";
import type { RefusedLog } from "./refusalApi";

/*
 * Picking what to refuse of a log. Times are minutes after midnight of the day the log started, so a log that runs past
 * midnight goes over 1440. The API checks it all again.
 */

type Log = { id: number; startedAt: string; endedAt: string; minutes: number };

/** Nothing of a log, all of it, or some parts. */
export type Choice = { take: "none" | "all" | "part"; parts: Span[] };

export function logSpan(log: Log): Span {
    const s = minutesOfDay(log.startedAt);
    return { s, e: s + log.minutes };
}

/** Long enough to refuse a part of it and keep the rest. */
export const canSplit = (log: Log) => log.minutes >= 2 * MIN_ENTRY;

/** The part first offered: the log's last hour, or the last half of a short one. */
export function firstPart(log: Log): Span {
    const { s, e } = logSpan(log);
    const length = log.minutes >= 60 + MIN_ENTRY ? 60 : Math.floor(log.minutes / 2 / 5) * 5;
    return { s: Math.max(s, e - length), e };
}

/** Another part to offer beside those picked: up to an hour at the start of the first stretch still kept. Null when nothing is. */
export function nextPart(log: Log, parts: Span[]): Span | null {
    let { s } = logSpan(log);
    for (const p of [...parts].sort((a, b) => a.s - b.s)) {
        if (p.s - s >= MIN_ENTRY) return hourOf(s, p.s);
        s = Math.max(s, p.e);
    }
    const { e } = logSpan(log);
    return e - s >= MIN_ENTRY ? hourOf(s, e) : null;
}

/** An hour from `s`, or all of a stretch that would leave too little after it. */
const hourOf = (s: number, e: number): Span => ({ s, e: e - s >= 60 + MIN_ENTRY ? s + 60 : e });

/** A time of day as a minute of the log: after midnight for a log that runs past it. */
export function minuteIn(log: Log, time: number): number {
    const { s, e } = logSpan(log);
    const m = time % DAY;
    return m < s && m + DAY <= e ? m + DAY : m;
}

/** What is wrong with the parts picked of a log, or null. */
export function partsError(log: Log, parts: Span[]): string | null {
    const { s, e } = logSpan(log);
    if (parts.some((p) => p.e <= p.s)) return "The end has to be after the start.";
    if (parts.some((p) => p.s < s || p.e > e)) return `Pick times between ${fmtMinutes(s)} and ${fmtMinutes(e)}.`;
    const ordered = [...parts].sort((a, b) => a.s - b.s);
    if (ordered.some((p, i) => i > 0 && p.s < ordered[i - 1].e)) return "These parts overlap.";
    // parts that touch are one; a gap of nothing between two pieces is no piece
    const edges = [s, ...ordered.flatMap((p) => [p.s, p.e]), e];
    const kept = edges.flatMap((m, i) => (i % 2 ? [m - edges[i - 1]] : []));
    if (kept.some((m) => m > 0 && m < MIN_ENTRY) || ordered.some((p) => p.e - p.s < MIN_ENTRY)) {
        return `Each part you refuse or keep has to be at least ${MIN_ENTRY} minutes.`;
    }
    return null;
}

export function refusedMinutes(log: Log, choice: Choice | undefined): number {
    if (!choice || choice.take === "none") return 0;
    return choice.take === "all" ? log.minutes : choice.parts.reduce((t, p) => t + Math.max(0, p.e - p.s), 0);
}

/** The choices as the API takes them, with each log's times as they are on screen. */
export function refusedLogs(logs: Log[], choices: Record<number, Choice>): RefusedLog[] {
    return logs.flatMap((log) => {
        const choice = choices[log.id];
        if (!choice || choice.take === "none") return [];
        const { s } = logSpan(log);
        const at = (m: number) => new Date(+new Date(log.startedAt) + (m - s) * 60_000).toISOString();
        const parts = choice.take === "all"
            ? [{ startedAt: log.startedAt, endedAt: log.endedAt }]
            : choice.parts.map((p) => ({ startedAt: at(p.s), endedAt: at(p.e) }));
        return [{ entryId: log.id, startedAt: log.startedAt, endedAt: log.endedAt, parts }];
    });
}
