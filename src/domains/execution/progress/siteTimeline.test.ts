import { describe, expect, it } from "vitest";
import { siteProgress } from "@/test/fixtures/siteProgress";
import { barOf, daysText, equalPercents, monthTicks, overallPath, placeOf, spanOf, weightText } from "./siteTimeline";

const site = siteProgress.managed;
// ten days, so each is a tenth of the width
const ten = { from: "2026-10-01", to: "2026-10-10" };

describe("the site timeline's days", () => {
    it("runs from the site's start to its last deadline, or to today once that has passed", () => {
        expect(spanOf(site, "2026-09-30")).toEqual({ from: "2026-06-27", to: "2026-12-27" });
        expect(spanOf(site, "2027-01-15")).toEqual({ from: "2026-06-27", to: "2027-01-15" });
    });

    it("places each day in turn, and a bar over its first and last day both", () => {
        expect(placeOf(ten, "2026-10-01")).toBe(0);
        expect(placeOf(ten, "2026-10-06")).toBe(50);
        expect(barOf(ten, "2026-10-01", "2026-10-10")).toEqual({ left: 0, width: 100 });
        expect(barOf(ten, "2026-10-06", "2026-10-07")).toEqual({ left: 50, width: 20 });
        // a day outside stays at the edge
        expect(placeOf(ten, "2026-09-01")).toBe(0);
        expect(placeOf(ten, "2026-12-01")).toBe(100);
    });

    it("names the months that begin on it, fewer when there is less room", () => {
        const span = spanOf(site, "2026-09-30");
        expect(monthTicks(span, 700).map((t) => t.label)).toEqual(["Jul 2026", "Aug", "Sep", "Oct", "Nov", "Dec"]);
        expect(monthTicks(span, 210).map((t) => t.label)).toEqual(["Jul 2026", "Sep", "Nov"]);
        expect(monthTicks({ from: "2026-10-05", to: "2026-10-20" }, 700)).toEqual([{ day: "2026-10-05", label: "Oct 2026" }]);
        expect(monthTicks({ from: "2026-12-01", to: "2027-01-20" }, 700).map((t) => t.label)).toEqual(["Dec 2026", "Jan 2027"]);
    });

    it("draws the whole site flat until the day it changed, and on to the last day", () => {
        const points = [{ at: "2026-10-01T09:00:00Z", progressPct: 10 }, { at: "2026-10-06T09:00:00Z", progressPct: 40 }];
        expect(overallPath(points, ten, "2026-10-09")).toBe("M0 90H50V60H80");
        expect(overallPath([], ten, "2026-10-09")).toBe("");
    });
});

describe("the site timeline's words and weights", () => {
    it("says how long is left, or how late it is", () => {
        expect([5, 1, 0, -1, -9].map(daysText)).toEqual(["5 days left", "1 day left", "due today", "1 day late", "9 days late"]);
    });

    it("shows a weight as a percentage, and splits 100% without losing any", () => {
        expect(weightText(0.3333)).toBe("33.33%");
        expect(weightText(0.25)).toBe("25%");
        expect(equalPercents(3)).toEqual([33.34, 33.33, 33.33]);
        expect(equalPercents(4)).toEqual([25, 25, 25, 25]);
    });
});
