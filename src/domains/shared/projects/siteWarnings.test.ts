import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectSummary } from "./projectsApi";
import { isLateSite, siteWarningWords } from "./siteWarnings";

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-30T09:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("a site's warning", () => {
    it("says what needs attention, and how much of it is done", () => {
        const near = (days: number) => siteWarningWords("Paint", { warning: "deadline_near", days, progressPct: 40, plannedPct: 45 });
        expect(near(5)).toEqual({ text: "Paint is due in 5 days", sub: "40% done" });
        expect(near(1).text).toBe("Paint is due tomorrow");
        expect(near(0).text).toBe("Paint is due today");
        expect(siteWarningWords("The site", { warning: "deadline_passed", days: 1, progressPct: 90, plannedPct: null }).text).toBe("The site is 1 day late");
        expect(siteWarningWords("Paint", { warning: "behind", days: 9, progressPct: 20, plannedPct: 55 }))
            .toEqual({ text: "Paint is behind its plan", sub: "20% done, 55% planned by today" });
        expect(siteWarningWords("Paint", { warning: "quiet", days: 7, progressPct: 20, plannedPct: 25 }).text).toBe("Nothing logged on Paint for 7 days");
    });
});

describe("a late site", () => {
    const lobby = { domain: "execution", status: "active", progressPct: 60, targetDate: "2026-09-30", lateWorkTypes: 0 } as ProjectSummary;

    it("is an active one past its deadline, or with work past its own", () => {
        expect(isLateSite(lobby)).toBe(false);
        expect(isLateSite({ ...lobby, targetDate: "2026-09-29" })).toBe(true);
        expect(isLateSite({ ...lobby, lateWorkTypes: 1 })).toBe(true);
    });

    it("is not one that is done, paused or a Design project", () => {
        const late = { ...lobby, targetDate: "2026-09-29" };
        expect(isLateSite({ ...late, progressPct: 100 })).toBe(false);
        expect(isLateSite({ ...late, status: "hold" })).toBe(false);
        expect(isLateSite({ ...late, domain: "design" })).toBe(false);
    });
});
