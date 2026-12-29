import { useSyncExternalStore } from "react";
import { onSessionReset } from "@/app/session/sessionReset";
import type { WorkEntry } from "./workApi";

/*
 * The Log work window is opened from many places (the top bar, project cards, the timer), so it
 * lives outside any one page: this says whether it is open and how, and <LogWorkHost /> shows it.
 */

export type LogWorkOptions = {
    projectId?: number;
    /** Opened from the Execution side: on a site, for someone who has any that takes hours. */
    onSite?: boolean;
    /** "yyyy-MM-dd"; today when left out. */
    date?: string;
    /** The day can't be changed: a day picked on My work's activity. */
    fixedDay?: boolean;
    startMin?: number;
    endMin?: number;
    /** "Log overtime": opens on the end of the working day, up to now. */
    overtime?: boolean;
    /** Editing an entry rather than logging a new one. */
    edit?: WorkEntry;
    /** A timer stopped before an entry's 5 minutes: how many minutes it ran, as it is logged as 5. */
    shortTimer?: number;
};

type Open = LogWorkOptions & { n: number };

let open: Open | null = null;
let count = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function openLogWork(options: LogWorkOptions = {}) {
    open = { ...options, n: ++count };
    emit();
}

export function closeLogWork() {
    open = null;
    emit();
}

export function useLogWork(): Open | null {
    return useSyncExternalStore(
        (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        () => open,
    );
}

// an entry being edited belongs to the person who opened it
onSessionReset(closeLogWork);
