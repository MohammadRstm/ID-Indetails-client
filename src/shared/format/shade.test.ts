import { describe, expect, it } from "vitest";
import { changeShade, marginShade, owedShade, profitShade, shareShade } from "./shade";

describe("good and bad figures", () => {
    it("goes from the worst red to the best green with the margin", () => {
        expect([-0.5, -0.1, 0.1, 0.2, 0.3, 0.5].map(marginShade)).toEqual(["bad-3", "bad-2", "bad-1", "good-1", "good-2", "good-3"]);
        expect(marginShade(0)).toBe("bad-1");
        expect(marginShade(null)).toBeUndefined();
    });

    it("judges profit by its share of the revenue", () => {
        expect(profitShade(1000, 650)).toBe("good-2");
        expect(profitShade(1000, 1100)).toBe("bad-2");
        expect(profitShade(0, 100)).toBe("bad-3");
        expect(profitShade(0, 0)).toBeUndefined();
    });

    it("reddens with the share still owed, and is never green while some is overdue", () => {
        expect(owedShade(0, 1000)).toBe("good-3");
        expect(owedShade(570, 430)).toBe("bad-1");
        expect(owedShade(1000, 0)).toBe("bad-3");
        expect(owedShade(100, 900, 50)).toBe("bad-1");
        expect(owedShade(900, 100, 50)).toBe("bad-3");
        expect(owedShade(0, 0)).toBeUndefined();
    });

    it("compares with the period before, when there is one", () => {
        expect(changeShade(130, 100)).toBe("good-3");
        expect(changeShade(100, 100)).toBe("good-1");
        expect(changeShade(60, 100)).toBe("bad-3");
        expect(changeShade(60, 0)).toBeUndefined();
    });

    it("judges how many of the group did it", () => {
        expect(shareShade(10, 10)).toBe("good-3");
        expect(shareShade(1, 10)).toBe("bad-3");
        expect(shareShade(0, 0)).toBeUndefined();
    });
});
