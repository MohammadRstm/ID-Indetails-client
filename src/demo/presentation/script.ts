import { anonymous } from "@/api/http";
import { rememberChoice } from "@/domains/company/companyPeriod";
import { closeLogWork, openLogWork } from "@/domains/design/work/logWorkStore";

/*
 * The demo's self-playing presentation is the lead's own data, not code: a JSON script the demo API serves from the lead's
 * files (GET /api/demo/presentation). Each step signs in as its person (the demo's "Sign in as"), opens its page,
 * highlights its target and shows its caption for `duration` milliseconds. Targets are found by their visible text (or
 * CSS), then widened to the nearest `up` ancestor, so the script survives small layout changes.
 *
 * {
 *   "steps": [{
 *     "chapter": "The company", "title": "…", "body": "…",
 *     "persona": { "kind": "staff", "id": 1 },          // or { "kind": "client", "id": 3 }: a portal account
 *     "path": "/company/overview",
 *     "target": { "text": "What the company keeps", "up": ".panel" },
 *     "duration": 20000, "cardAt": "right",              // "right", "top" or "right top"
 *     "period": { "from": "2025-12-01", "to": "2026-11-30" }, // the company pages' period, picked before the page opens
 *     "open": "logWork",                                 // opens the Log work window, closed when the step ends
 *     "proton": "A question Proton is asked",
 *     "external": "https://example.com/projects/x"       // the last step: leaves for the lead's website
 *   }]
 * }
 */

export type Persona = { kind: "staff" | "client"; id: number };
export type Target = { text?: string; css?: string; within?: string; up?: string };

export type Step = {
    chapter: string;
    title: string;
    body: string;
    persona: Persona;
    path: string;
    target?: Target;
    duration?: number;
    proton?: string;
    external?: string;
    period?: { from: string; to: string };
    open?: "logWork";
    settle?: number;
    block?: ScrollLogicalPosition;
    cardAt?: string;
};

export type Script = { steps: Step[] };

export const loadScript = () => anonymous<Script>("get", "/demo/presentation");

/** What runs before a step's page opens. */
export function before(step: Step) {
    if (step.period) rememberChoice({ mode: "custom", from: step.period.from, to: step.period.to });
}

/** What runs once the page is open; returns what undoes it when the step ends. */
export function act(step: Step): (() => void) | null {
    const leave: (() => void)[] = [];
    if (step.open === "logWork") {
        openLogWork();
        leave.push(closeLogWork);
    }
    if (step.proton) {
        leave.push(() => document.querySelector<HTMLButtonElement>('.proton-panel button[aria-label="Close"]')?.click());
    }
    return leave.length ? () => leave.forEach((undo) => undo()) : null;
}
