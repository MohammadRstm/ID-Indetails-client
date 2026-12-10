import type { ObjectiveWindow } from "../leadSearchApi";

/** A list typed one item per line: its items, trimmed, without the empty lines. */
export const linesOf = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

/** A market is a two-letter country code, as the API takes it. */
export const isMarketCode = (code: string) => /^[A-Z]{2}$/.test(code.trim().toUpperCase());

export const WINDOW: Record<ObjectiveWindow, { label: string; hint: string }> = {
    signal: { label: "Signals", hint: "Signs that someone is planning a building" },
    tender: { label: "Tenders", hint: "Tenders and calls for consultants" },
};

/** The number of pages a search checks, as typed: whole pages, at most what the API allows. */
export const PAGES_SHAPE = { digits: 3, decimals: 0, max: 100 };
