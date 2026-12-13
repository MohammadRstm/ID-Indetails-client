import { afterEach, describe, expect, it } from "vitest";
import { setBrand } from "./brand";
import { setTheme } from "./theme";

const root = document.documentElement;

describe("the company's look", () => {
    afterEach(() => {
        setTheme("light");
        document.head.querySelector('meta[name="theme-color"]')?.remove();
    });

    it("leaves the page as it always was until a company sets its own", () => {
        expect(root.hasAttribute("data-brand")).toBe(false);
        expect(root.hasAttribute("data-orb")).toBe(false);
        expect(localStorage.getItem("hl-brand")).toBeNull();
    });

    it("puts a monochrome theme and a greyscale orb on the page, and remembers them for the next visit", () => {
        const bar = document.createElement("meta");
        bar.name = "theme-color";
        document.head.append(bar);

        setBrand({ name: "BAD.", theme: "monochrome", orbStyle: "greyscale" });
        expect(root.getAttribute("data-brand")).toBe("monochrome");
        expect(root.getAttribute("data-orb")).toBe("greyscale");
        expect(JSON.parse(localStorage.getItem("hl-brand")!)).toEqual({ name: "BAD.", theme: "monochrome", orbStyle: "greyscale" });
        // the phone's bar takes the monochrome top bar's colour in dark mode
        setTheme("dark");
        expect(bar.content).toBe("#141414");

        setBrand({ name: null, theme: "default", orbStyle: "colour" });
        expect(root.hasAttribute("data-brand")).toBe(false);
        expect(root.hasAttribute("data-orb")).toBe(false);
        expect(localStorage.getItem("hl-brand")).toBeNull();
        expect(bar.content).toBe("#131A1B");
    });
});
