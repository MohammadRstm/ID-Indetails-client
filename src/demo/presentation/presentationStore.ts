/*
 * Where the presentation stands, kept in sessionStorage so it carries on after the reload a portal sign-in needs, and the
 * way to start it from anywhere (the sign-in page's button, Alt+Shift+P).
 */

export const KEY = "demo-presentation";
export type Saved = { index: number; playing: boolean; persona: string | null };

export function load(): Saved | null {
    try {
        const raw = sessionStorage.getItem(KEY);
        return raw ? (JSON.parse(raw) as Saved) : null;
    } catch {
        return null;
    }
}

export function save(saved: Saved | null) {
    try {
        if (saved) sessionStorage.setItem(KEY, JSON.stringify(saved));
        else sessionStorage.removeItem(KEY);
    } catch {
        // the presentation still runs, it just can't survive a reload
    }
}

/** Starts the presentation from the first step (the sign-in page's button and Alt+Shift+P call this). */
export function startPresentation() {
    save({ index: 0, playing: true, persona: null });
    window.dispatchEvent(new Event(KEY));
}
