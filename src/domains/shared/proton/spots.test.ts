import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIT_MS, ROW_WAIT_MS, WAIT_MS, scrollToSpot, showSpot } from "./spots";

const scrolled = vi.fn();

/** A part of the page, marked as the app marks it, with rows of its list inside. */
function part(spot: string, rows: string[] = []) {
    const element = document.createElement("div");
    element.setAttribute("data-proton-spot", spot);
    for (const row of rows) {
        const child = document.createElement("div");
        child.setAttribute("data-proton-row", row);
        element.appendChild(child);
    }
    document.body.appendChild(element);
    return element;
}

const ask = (spot: string, row: { kind: string; id: number } | null = null) => ({ spot, row, label: "the list of clients" });

beforeEach(() => {
    vi.useFakeTimers();
    scrolled.mockReset();
    // jsdom draws nothing, so it can't scroll: what was asked of it is what counts
    Element.prototype.scrollIntoView = scrolled;
});

afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
});

describe("Proton scrolling to a part of the page", () => {
    it("scrolls to the part below the top bar, lights it for two seconds and leaves the keyboard alone", async () => {
        const list = part("clients_list");
        const input = document.createElement("input");
        document.body.appendChild(input);
        input.focus();

        const result = showSpot(ask("clients_list"), { moved: false });
        await vi.advanceTimersByTimeAsync(1_000);

        expect(await result).toBe("shown");
        expect(scrolled).toHaveBeenCalledWith({ behavior: "smooth", block: "start" });
        expect(scrolled.mock.contexts[0]).toBe(list);
        expect(list).toHaveClass("proton-spot-lit");
        expect(document.activeElement).toBe(input);

        await vi.advanceTimersByTimeAsync(LIT_MS);
        expect(list).not.toHaveClass("proton-spot-lit");
    });

    it("jumps without the smooth scroll for someone who prefers less motion", async () => {
        vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("reduce"), media: query }));
        part("clients_list");

        const result = showSpot(ask("clients_list"), { moved: false });
        await vi.advanceTimersByTimeAsync(1_000);

        expect(await result).toBe("shown");
        expect(scrolled).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
    });

    it("waits for a part that shows once the page has loaded", async () => {
        const result = showSpot(ask("clients_list"), { moved: true });
        await vi.advanceTimersByTimeAsync(2_000);
        expect(scrolled).not.toHaveBeenCalled();

        part("clients_list");
        await vi.advanceTimersByTimeAsync(1_000);
        expect(await result).toBe("shown");
        expect(scrolled).toHaveBeenCalledTimes(1);
    });

    it("says it couldn't find a part the page doesn't show, and scrolls nowhere", async () => {
        part("clients_charts");
        const report = vi.fn();

        const result = scrollToSpot(ask("clients_list"), null, { moved: false, report, go: vi.fn() });
        await vi.advanceTimersByTimeAsync(WAIT_MS + 500);

        expect(await result).toBe("missing");
        expect(report).toHaveBeenCalledWith("I couldn't find the list of clients on this page.");
        expect(scrolled).not.toHaveBeenCalled();
    });

    it("scrolls to the row of the record it means, in the middle of the screen", async () => {
        const list = part("clients_list", ["client:3", "client:7"]);

        const result = showSpot(ask("clients_list", { kind: "client", id: 7 }), { moved: false });
        await vi.advanceTimersByTimeAsync(1_000);

        expect(await result).toBe("row_shown");
        const row = list.querySelector('[data-proton-row="client:7"]');
        expect(scrolled.mock.contexts[0]).toBe(row);
        expect(scrolled).toHaveBeenCalledWith({ behavior: "smooth", block: "center" });
        expect(row).toHaveClass("proton-spot-lit");
    });

    it("opens the record itself when its row isn't shown in the list, and says so", async () => {
        part("clients_list", ["client:3"]);
        const report = vi.fn();
        const go = vi.fn();

        const result = scrollToSpot(ask("clients_list", { kind: "client", id: 7 }), { path: "/design/clients/7", label: "Acme" }, { moved: false, report, go });
        await vi.advanceTimersByTimeAsync(ROW_WAIT_MS + 500);

        expect(await result).toBe("row_missing");
        expect(go).toHaveBeenCalledWith("/design/clients/7");
        expect(report).toHaveBeenCalledWith("It isn't shown in the list of clients here, so I opened Acme instead.");
        expect(scrolled).not.toHaveBeenCalled();
    });

    it("stops when a newer answer takes over, saying nothing", async () => {
        const report = vi.fn();
        const controller = new AbortController();

        const result = scrollToSpot(ask("clients_list"), null, { moved: false, signal: controller.signal, report, go: vi.fn() });
        controller.abort();
        part("clients_list");
        await vi.advanceTimersByTimeAsync(WAIT_MS + 500);

        expect(await result).toBe("missing");
        expect(report).not.toHaveBeenCalled();
        expect(scrolled).not.toHaveBeenCalled();
    });

    it("looks for nothing but a spot's own name", async () => {
        part("clients_list");

        const result = showSpot(ask('clients_list"], body, [x="'), { moved: false });
        await vi.advanceTimersByTimeAsync(WAIT_MS);

        expect(await result).toBe("missing");
        expect(scrolled).not.toHaveBeenCalled();
    });
});
