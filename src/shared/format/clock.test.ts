import { describe, expect, it } from "vitest";
import { fmtClock } from "./clock";

describe("a video's length as m:ss", () => {
    it("writes minutes and two-digit seconds", () => {
        expect(fmtClock(0)).toBe("0:00");
        expect(fmtClock(7)).toBe("0:07");
        expect(fmtClock(65)).toBe("1:05");
        expect(fmtClock(900)).toBe("15:00");
    });

    it("rounds to the whole second, and carries 59.6 over to the minute", () => {
        expect(fmtClock(12.4)).toBe("0:12");
        expect(fmtClock(12.5)).toBe("0:13");
        expect(fmtClock(59.6)).toBe("1:00");
    });

    it("never writes a negative or a broken length", () => {
        expect(fmtClock(-3)).toBe("0:00");
        expect(fmtClock(Number.NaN)).toBe("0:00");
    });
});
