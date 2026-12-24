import { describe, expect, it } from "vitest";
import { canSplit, firstPart, minuteIn, nextPart, partsError, refusedLogs, refusedMinutes } from "./refuseParts";

// 9 AM to noon in Beirut
const morning = { id: 1, startedAt: "2026-09-29T06:00:00Z", endedAt: "2026-09-29T09:00:00Z", minutes: 180 };
// 11 PM to 1 AM
const night = { id: 2, startedAt: "2026-09-29T20:00:00Z", endedAt: "2026-09-29T22:00:00Z", minutes: 120 };
const span = (s: number, e: number) => ({ s: s * 60, e: e * 60 });

describe("Picking what to refuse of a log", () => {
    it("offers the last hour first, or the last half of a short log", () => {
        expect(firstPart(morning)).toEqual(span(11, 12));
        expect(firstPart({ ...morning, minutes: 45 })).toEqual({ s: 9 * 60 + 25, e: 9 * 60 + 45 });
        expect(canSplit({ ...morning, minutes: 9 })).toBe(false);
    });

    it("offers another part where the log is still kept, and none once nothing is", () => {
        expect(nextPart(morning, [span(11, 12)])).toEqual(span(9, 10));
        expect(nextPart(morning, [span(9, 10)])).toEqual(span(10, 11));
        expect(nextPart(morning, [span(9, 12)])).toBeNull();
    });

    it("reads a time after midnight as part of a log that runs past it", () => {
        expect(minuteIn(night, 30)).toBe(24 * 60 + 30);
        expect(minuteIn(night, 23 * 60 + 30)).toBe(23 * 60 + 30);
        expect(partsError(night, [{ s: 23 * 60 + 30, e: 24 * 60 + 30 }])).toBeNull();
    });

    it("says what is wrong with the parts", () => {
        expect(partsError(morning, [span(9, 10), span(11, 12)])).toBeNull();
        expect(partsError(morning, [span(11, 10)])).toBe("The end has to be after the start.");
        expect(partsError(morning, [span(8, 10)])).toBe("Pick times between 9:00 AM and 12:00 PM.");
        expect(partsError(morning, [span(9, 11), span(10, 12)])).toBe("These parts overlap.");
        // 3 minutes would be left at the start
        expect(partsError(morning, [{ s: 9 * 60 + 3, e: 10 * 60 }])).toBe("Each part you refuse or keep has to be at least 5 minutes.");
    });

    it("sends each log with its times on screen and the parts as instants", () => {
        const choices = { 1: { take: "all" as const, parts: [] }, 2: { take: "part" as const, parts: [{ s: 24 * 60, e: 25 * 60 }] } };
        expect(refusedMinutes(morning, choices[1]) + refusedMinutes(night, choices[2])).toBe(240);
        expect(refusedLogs([morning, night], choices)).toEqual([
            { entryId: 1, startedAt: morning.startedAt, endedAt: morning.endedAt, parts: [{ startedAt: morning.startedAt, endedAt: morning.endedAt }] },
            { entryId: 2, startedAt: night.startedAt, endedAt: night.endedAt, parts: [{ startedAt: "2026-09-29T21:00:00.000Z", endedAt: "2026-09-29T22:00:00.000Z" }] },
        ]);
    });
});
