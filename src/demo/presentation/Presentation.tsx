import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { anonymous } from "@/api/http";
import type { AuthResponse } from "@/api/types";
import { useSession } from "@/app/session/useSession";
import { useDemo } from "@/demo/useDemo";
import { act, before, loadScript, type Persona, type Step, type Target } from "./script";
import { KEY, load, save, startPresentation, type Saved } from "./presentationStore";
import "./presentation.css";

/*
 * The demo server's presentation: plays the lead's script (script.ts) one step after another on the real app, signing in
 * as each step's person through the demo's "Sign in as", opening its page, highlighting one part of it and captioning it.
 * Space pauses, the arrows step, Esc ends. Its place is kept in sessionStorage, so it carries on after the reload a portal
 * sign-in needs. Off the demo server it renders nothing and never asks for the script.
 */

/** For rehearsing: sessionStorage "demo-presentation-speed" = 0.25 plays it four times faster. */
function speed(): number {
    try {
        return Number(sessionStorage.getItem("demo-presentation-speed")) || 1;
    } catch {
        return 1;
    }
}

const personaKey = (p: Persona) => `${p.kind}:${p.id}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function visible(el: Element): el is HTMLElement {
    const r = (el as HTMLElement).getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
}

/** The element a step points at: by CSS, or the smallest visible element whose text is (or starts with) the given text. */
function find(target: Target): HTMLElement | null {
    let el: HTMLElement | null = null;
    if (target.css) {
        el = [...document.querySelectorAll(target.css)].find(visible) ?? null;
    } else if (target.text) {
        const want = target.text.toLowerCase();
        const scope = target.within ? document.querySelector(target.within) ?? document.body : document.body;
        let best: HTMLElement | null = null;
        for (const node of scope.querySelectorAll<HTMLElement>("h1,h2,h3,h4,button,a,label,th,dt,span,div,p,b,strong,li,td")) {
            if (node.closest(".tour-ui")) continue;
            const text = (node.innerText ?? "").trim().toLowerCase();
            if (!text || !(text === want || text.startsWith(want)) || !visible(node)) continue;
            if (!best || node.innerText.length < best.innerText.length) best = node;
        }
        el = best;
    }
    if (el && target.up) el = (el.closest(target.up) as HTMLElement | null) ?? el;
    return el;
}

async function waitFor(target: Target, timeout = 8000): Promise<HTMLElement | null> {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
        const el = find(target);
        if (el) return el;
        await sleep(150);
    }
    return null;
}

/** Types a question into Proton's panel and sends it, as a person would. */
async function askProton(question: string) {
    const input = () => document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Ask Proton"]');
    if (!input()) {
        // Proton loads a moment after the page: wait for its button
        const button = await waitFor({ css: 'button[aria-label^="Proton"]' }, 12000);
        button?.click();
        for (let i = 0; i < 60 && !input(); i++) await sleep(150);
    }
    const box = input();
    if (!box) return;
    box.focus();
    const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    // typed a few letters at a time, so the room sees the question being asked
    for (let i = 1; i <= question.length; i += 3) {
        setValue?.call(box, question.slice(0, i));
        box.dispatchEvent(new Event("input", { bubbles: true }));
        await sleep(30);
    }
    setValue?.call(box, question);
    box.dispatchEvent(new Event("input", { bubbles: true }));
    await sleep(300);
    document.querySelector<HTMLButtonElement>('.proton-composer button[aria-label="Send"]')?.click();
}

export default function Presentation() {
    const demo = useDemo();
    const script = useQuery({ queryKey: ["demo", "presentation"], queryFn: loadScript, enabled: demo, staleTime: Infinity, retry: false });
    const steps = script.data?.steps ?? [];
    return demo ? <Player steps={steps} /> : null;
}

function Player({ steps }: { steps: Step[] }) {
    const [saved, setSaved] = useState<Saved | null>(load);
    // the highlight and the step's readiness, each for the step it belongs to: a new step starts with neither
    const [spot, setSpot] = useState<{ index: number; rect: DOMRect } | null>(null);
    const [readyFor, setReadyFor] = useState<number | null>(null);
    const targetRef = useRef<HTMLElement | null>(null);
    const timer = useRef<{ id: number; endsAt: number; remaining: number } | null>(null);
    const runId = useRef(0);
    const leaving = useRef<(() => void) | null>(null);
    const targetSpec = useRef<Target | null>(null);
    const navigate = useNavigate();
    const location = useLocation();
    const { adopt } = useSession();

    const step: Step | undefined = saved ? steps[saved.index] : undefined;
    const rect = saved && spot?.index === saved.index ? spot.rect : null;
    const ready = saved !== null && readyFor === saved.index;

    const update = useCallback((next: Saved | null) => {
        save(next);
        setSaved(next);
    }, []);

    const stop = useCallback(() => {
        leaving.current?.();
        leaving.current = null;
        if (timer.current) window.clearTimeout(timer.current.id);
        timer.current = null;
        update(null);
        setSpot(null);
    }, [update]);

    const go = useCallback((index: number) => {
        if (timer.current) window.clearTimeout(timer.current.id);
        timer.current = null;
        const current = load();
        if (index < 0) index = 0;
        if (index >= steps.length) return stop();
        update({ index, playing: current?.playing ?? true, persona: current?.persona ?? null });
    }, [steps.length, stop, update]);

    const togglePlay = useCallback(() => {
        const current = load();
        if (!current) return;
        const playing = !current.playing;
        if (!playing && timer.current) {
            window.clearTimeout(timer.current.id);
            timer.current = { ...timer.current, remaining: Math.max(0, timer.current.endsAt - Date.now()) };
        }
        update({ ...current, playing });
    }, [update]);

    // started from elsewhere (the sign-in page's button)
    useEffect(() => {
        const onStart = () => setSaved(load());
        window.addEventListener(KEY, onStart);
        return () => window.removeEventListener(KEY, onStart);
    }, []);

    // keys: Alt+Shift+P starts it anywhere; while it runs, Space, the arrows and Esc control it
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.altKey && e.shiftKey && e.code === "KeyP") { e.preventDefault(); startPresentation(); return; }
            const current = load();
            if (!current) return;
            const typing = (e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable=true]");
            if (typing && e.key !== "Escape") return;
            if (e.key === "Escape") { e.preventDefault(); stop(); }
            else if (e.key === "ArrowRight") { e.preventDefault(); go(current.index + 1); }
            else if (e.key === "ArrowLeft") { e.preventDefault(); go(current.index - 1); }
            else if (e.key === " ") { e.preventDefault(); togglePlay(); }
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    }, [go, stop, togglePlay]);

    // runs a step: the right person, the right page, the highlight, its action
    useEffect(() => {
        if (!saved || !step) return;
        const id = ++runId.current;
        leaving.current?.();
        leaving.current = null;
        targetRef.current = null;
        targetSpec.current = null;
        (async () => {
            const want = personaKey(step.persona);
            if (saved.persona !== want) {
                if (step.persona.kind === "client") {
                    await anonymous("post", "/dev/portal-sign-in", { accountId: step.persona.id });
                    update({ ...saved, persona: want });
                    window.location.assign(step.path);
                    return;
                }
                adopt(await anonymous<AuthResponse>("post", "/dev/sign-in", { userId: step.persona.id }));
                update({ ...saved, persona: want });
                await sleep(400);
                if (id !== runId.current) return;
            }
            if (step.external) {
                stop();
                window.location.assign(step.external);
                return;
            }
            before(step);
            if (`${window.location.pathname}${window.location.search}` !== step.path) navigate(step.path);
            await sleep(step.settle ?? 900);
            if (id !== runId.current) return;
            leaving.current = act(step);
            if (step.open) await sleep(700);
            if (step.proton && speed() >= 1) await askProton(step.proton); // rehearsals at speed skip the paid question
            if (id !== runId.current) return;
            const el = step.target ? await waitFor(step.target) : null;
            if (id !== runId.current) return;
            if (!el && step.target) console.warn(`[presentation] step ${saved.index + 1} (${step.title}): nothing matched`, step.target);
            if (el) {
                el.scrollIntoView({ block: step.block ?? "center", behavior: "smooth" });
                await sleep(500);
                targetRef.current = el;
                targetSpec.current = step.target ?? null;
                setSpot({ index: saved.index, rect: el.getBoundingClientRect() });
            }
            if (id !== runId.current) return;
            setReadyFor(saved.index);
        })().catch(() => setReadyFor(saved.index));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- a step runs once, when it becomes the current one (or once the script has loaded)
    }, [saved?.index, saved?.persona === null, steps.length]);

    // the timer to the next step, held while paused
    useEffect(() => {
        if (!saved || !step || !ready) return;
        if (!saved.playing) return;
        const remaining = timer.current?.remaining ?? (step.duration ?? 8000) * speed();
        const endsAt = Date.now() + remaining;
        const tid = window.setTimeout(() => { timer.current = null; go(saved.index + 1); }, remaining);
        timer.current = { id: tid, endsAt, remaining };
        return () => window.clearTimeout(tid);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- restarts only when the step, its readiness or play changes
    }, [ready, saved?.playing, saved?.index]);

    // keeps the highlight on its element as the page scrolls or moves
    useEffect(() => {
        if (!saved) return;
        let frame = 0;
        const follow = () => {
            let el = targetRef.current;
            // a page that re-renders after loading replaces the element: find it again
            if (el && !el.isConnected && targetSpec.current) {
                el = find(targetSpec.current);
                targetRef.current = el;
            }
            if (el && el.isConnected) {
                const r = el.getBoundingClientRect();
                setSpot((old) => (old && old.index === saved.index && Math.abs(old.rect.top - r.top) < 1 && Math.abs(old.rect.left - r.left) < 1
                    && Math.abs(old.rect.width - r.width) < 1 && Math.abs(old.rect.height - r.height) < 1 ? old : { index: saved.index, rect: r }));
            }
            frame = requestAnimationFrame(follow);
        };
        frame = requestAnimationFrame(follow);
        return () => cancelAnimationFrame(frame);
    }, [saved, location.pathname]);

    if (!saved || !step) return null;
    const pad = 8;
    const duration = (step.duration ?? 8000) * speed();
    return createPortal(
        <div className="tour-ui" aria-live="polite">
            {rect ? (
                <div className="tour-spot" style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }} />
            ) : (
                <div className="tour-dim" />
            )}
            <div className={`tour-card ${(step.cardAt ?? "").split(" ").filter(Boolean).map((c) => `tour-at-${c}`).join(" ")}`}>
                <div className="tour-chapter">{step.chapter} · {saved.index + 1} / {steps.length}</div>
                <div className="tour-title">{step.title}</div>
                <div className="tour-body">{step.body}</div>
                <div className="tour-progress">
                    <span key={`${saved.index}-${ready}`} className={ready ? "run" : ""}
                        style={{ animationDuration: `${duration}ms`, animationPlayState: saved.playing ? "running" : "paused" }} />
                </div>
                <div className="tour-keys">
                    <button type="button" onClick={() => go(saved.index - 1)} aria-label="Previous">‹</button>
                    <button type="button" onClick={togglePlay}>{saved.playing ? "Pause" : "Play"}</button>
                    <button type="button" onClick={() => go(saved.index + 1)} aria-label="Next">›</button>
                    <span className="grow" />
                    <button type="button" onClick={stop}>End</button>
                </div>
            </div>
        </div>,
        document.body,
    );
}
