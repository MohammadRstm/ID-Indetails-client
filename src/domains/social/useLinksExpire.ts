import { useEffect, useEffectEvent, useRef } from "react";

const MAX_TIMER_MS = 2 ** 31 - 1;

/**
 * Thumbnail links are short-lived: the page is asked again when they have run out, and once when a picture fails to
 * load. Answers what an image's `onError` calls.
 */
export function useLinksExpire(expiresAt: string | undefined, refetch: () => unknown): () => void {
    const retried = useRef<string | undefined>(undefined);
    const reload = useEffectEvent(() => { void refetch(); });
    useEffect(() => {
        if (!expiresAt) return;
        const timer = setTimeout(reload, Math.min(MAX_TIMER_MS, Math.max(0, new Date(expiresAt).getTime() - Date.now())));
        return () => clearTimeout(timer);
    }, [expiresAt]);
    return () => {
        if (retried.current === expiresAt) return;
        retried.current = expiresAt;
        void refetch();
    };
}
