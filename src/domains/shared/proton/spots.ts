/**
 * Scrolling to a part of a page Proton named (22 Dec 2026): pages mark their parts with shared/utils/protonSpot.ts.
 */

/** How long a part may take to show (the page loads, then its data): after that the chat says it isn't there. */
export const WAIT_MS = 8_000;
/** How long a list may take to show its rows once the part is there, before the record opens on its own page instead. */
export const ROW_WAIT_MS = 3_000;
/** How long the part stays lit. */
export const LIT_MS = 2_000;
/** How often the page is looked at while waiting. */
const POLL_MS = 100;
/** Charts and lists above a part load after it: it is scrolled to once it has stopped moving, or after this long. */
const SETTLE_MS = 1_500;

const LIT = "proton-spot-lit";
const NAME = /^[a-z][a-z0-9_]*$/;

export type SpotAsk = { spot: string; row?: { kind: string; id: number } | null; label: string };

export type SpotResult = "shown" | "row_shown" | "row_missing" | "missing";

function find(selector: string, within: ParentNode = document): HTMLElement | null {
    return within.querySelector<HTMLElement>(selector);
}

const spotSelector = (spot: string) => `[data-proton-spot="${spot}"]`;
const rowSelector = (kind: string, id: number) => `[data-proton-row="${kind}:${id}"]`;

/** Waits for `selector` until `deadline`, looking every POLL_MS; the page swaps in on the next frames after a move. */
async function waitFor(look: () => HTMLElement | null, deadline: number, signal?: AbortSignal): Promise<HTMLElement | null> {
    for (;;) {
        if (signal?.aborted) return null;
        const found = look();
        if (found) return found;
        if (Date.now() >= deadline) return null;
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
}

/** Waits until the element stops moving (what loads above it has drawn), for SETTLE_MS at most. */
async function settled(element: HTMLElement, signal?: AbortSignal): Promise<void> {
    const until = Date.now() + SETTLE_MS;
    let last = element.getBoundingClientRect().top;
    while (Date.now() < until && !signal?.aborted) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS * 1.5));
        const now = element.getBoundingClientRect().top;
        if (Math.abs(now - last) < 1) return;
        last = now;
    }
}

const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Scrolls the element into view below the top bar (its scroll-margin, in client.css) and lights it up for LIT_MS.
 * It never takes the keyboard: nothing is focused, so the person can go on typing to Proton.
 */
export function reveal(element: HTMLElement, block: ScrollLogicalPosition = "start"): void {
    element.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block });
    element.classList.remove(LIT);
    // restart the light when the same part is asked for twice in a row
    void element.offsetWidth;
    element.classList.add(LIT);
    setTimeout(() => element.classList.remove(LIT), LIT_MS);
}

/**
 * Finds the part Proton named on the page, once it shows, and scrolls to it, or to its row when Proton named one.
 * `moved`: the page is changing, so the part is looked for only once the new page has started to draw (an old page
 * may have a part of the same name). Says what became of it; nothing is opened here.
 */
export async function showSpot(ask: SpotAsk, options: { moved: boolean; signal?: AbortSignal }): Promise<SpotResult> {
    if (!NAME.test(ask.spot)) return "missing";
    if (options.moved) await new Promise((resolve) => setTimeout(resolve, POLL_MS * 2));
    const start = Date.now();
    const part = await waitFor(() => find(spotSelector(ask.spot)), start + WAIT_MS, options.signal);
    if (!part) return "missing";

    const row = ask.row && NAME.test(ask.row.kind) && Number.isSafeInteger(ask.row.id) && ask.row.id > 0 ? ask.row : null;
    if (row) {
        // the row is looked for in the part (a page may list the same record twice), then on the whole page
        const look = () => find(rowSelector(row.kind, row.id), part) ?? find(rowSelector(row.kind, row.id));
        const found = await waitFor(look, Math.min(start + WAIT_MS, Date.now() + ROW_WAIT_MS), options.signal);
        if (found) {
            await settled(found, options.signal);
            if (!options.signal?.aborted) reveal(found, "center");
            return "row_shown";
        }
        return "row_missing";
    }

    await settled(part, options.signal);
    if (!options.signal?.aborted) reveal(part);
    return "shown";
}

/**
 * Looks for the part and says what became of it in the chat: a line when it isn't on the page, and when its row isn't
 * shown, the row's own record opens instead (`opens`, a route of this app) and the chat says so.
 */
export async function scrollToSpot(
    ask: SpotAsk, opens: { path: string; label: string } | null,
    options: { moved: boolean; signal?: AbortSignal; report?: (message: string) => void; go: (path: string) => void },
): Promise<SpotResult> {
    const result = await showSpot(ask, options);
    if (options.signal?.aborted) return result;
    const label = ask.label || "that part";
    if (result === "missing") options.report?.(`I couldn't find ${label} on this page.`);
    if (result === "row_missing" && opens) {
        options.go(opens.path);
        options.report?.(`It isn't shown in ${label} here, so I opened ${opens.label} instead.`);
    }
    return result;
}
