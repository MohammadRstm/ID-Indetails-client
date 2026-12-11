import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";

type Drag = {
    id: number;
    x: number;
    y: number;
    touch: boolean;
    axis: "x" | "y" | null;
    /** The feed it scrolls, and the pictures it swipes, under where it started. */
    feed: HTMLElement | null;
    pictures: HTMLElement | null;
    top: number;
    dx: number;
    trail: { y: number; t: number }[];
};

/** How far sideways, as a share of the picture's width, a picture is pulled before the next one comes in. */
const PULL = 0.18;

/**
 * Drags the phone's screen as a finger moves it: up and down scrolls the feed, and a flick carries on and slows down;
 * sideways on a post's pictures pulls the next one in, and springs back past the first or the last. A touch screen
 * scrolls the feed by itself, so only its sideways swipes are handled here. A drag never counts as a click on what it
 * started on.
 */
export function usePhoneDrag(onSwipe: (to: number) => void) {
    const drag = useRef<Drag | null>(null);
    const glide = useRef(0);
    const swallow = useRef(false);

    useEffect(() => () => cancelAnimationFrame(glide.current), []);

    const stopGlide = () => {
        cancelAnimationFrame(glide.current);
        glide.current = 0;
    };

    function onPointerDown(e: PointerEvent<HTMLElement>) {
        stopGlide();
        swallow.current = false;
        const target = e.target as HTMLElement;
        // a video keeps its own controls
        if (e.button !== 0 || target.closest("video")) return;
        const feed = target.closest<HTMLElement>(".phone-body");
        drag.current = {
            id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType === "touch", axis: null,
            feed, pictures: target.closest<HTMLElement>(".post-frame.swipe"), top: feed?.scrollTop ?? 0, dx: 0, trail: [{ y: e.clientY, t: e.timeStamp }],
        };
    }

    function onPointerMove(e: PointerEvent<HTMLElement>) {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (!d.axis) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
            d.axis = Math.abs(dx) > Math.abs(dy) && d.pictures ? "x" : "y";
            if (d.axis === "y" && (d.touch || !d.feed)) {
                drag.current = null;
                return;
            }
            e.currentTarget.setPointerCapture?.(e.pointerId);
            e.currentTarget.dataset.dragging = "";
            if (d.pictures) d.pictures.dataset.dragging = d.axis;
        }
        if (d.axis === "x" && d.pictures) {
            const at = Number(d.pictures.dataset.at);
            const last = Number(d.pictures.dataset.count) - 1;
            d.dx = (at === 0 && dx > 0) || (at === last && dx < 0) ? dx / 3 : dx;
            d.pictures.style.setProperty("--drag", `${d.dx}px`);
        } else if (d.feed) {
            d.feed.scrollTop = d.top - dy;
            d.trail.push({ y: e.clientY, t: e.timeStamp });
            if (d.trail.length > 8) d.trail.shift();
        }
    }

    function finish(e: PointerEvent<HTMLElement>, cancelled: boolean) {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        drag.current = null;
        if (!d.axis) return;
        swallow.current = !cancelled;
        delete e.currentTarget.dataset.dragging;
        if (d.pictures) delete d.pictures.dataset.dragging;

        if (d.axis === "x" && d.pictures) {
            const at = Number(d.pictures.dataset.at);
            const count = Number(d.pictures.dataset.count);
            const step = Math.abs(d.dx) > d.pictures.clientWidth * PULL ? (d.dx < 0 ? 1 : -1) : 0;
            // the new picture is put in place before the pull is let go, so it slides on from where the finger left it
            if (!cancelled && step !== 0 && at + step >= 0 && at + step < count) flushSync(() => onSwipe(at + step));
            d.pictures.style.removeProperty("--drag");
            return;
        }

        const feed = d.feed;
        const recent = d.trail.filter((p) => p.t >= e.timeStamp - 100);
        if (cancelled || !feed || recent.length < 2) return;
        const first = recent[0];
        const last = recent[recent.length - 1];
        let speed = last.t > first.t ? (last.y - first.y) / (last.t - first.t) : 0;
        if (Math.abs(speed) < 0.1) return;
        let before = performance.now();
        const carry = (now: number) => {
            const ms = now - before;
            before = now;
            feed.scrollTop -= speed * ms;
            speed *= Math.pow(0.996, ms);
            glide.current = Math.abs(speed) > 0.02 ? requestAnimationFrame(carry) : 0;
        };
        glide.current = requestAnimationFrame(carry);
    }

    function onClickCapture(e: MouseEvent) {
        if (!swallow.current) return;
        swallow.current = false;
        e.preventDefault();
        e.stopPropagation();
    }

    return {
        onPointerDown,
        onPointerMove,
        onPointerUp: (e: PointerEvent<HTMLElement>) => finish(e, false),
        onPointerCancel: (e: PointerEvent<HTMLElement>) => finish(e, true),
        onClickCapture,
        onWheel: stopGlide,
    };
}
