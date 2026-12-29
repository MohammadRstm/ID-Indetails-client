import { useEffect, useEffectEvent, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { errorMessage } from "@/api/errors";
import { toast } from "@/shared/components/Feedback/toast";
import ContextMenu from "@/shared/components/Overlays/ContextMenu";
import { tip } from "@/shared/components/Overlays/tip";
import { dayKey, fmtDur, fmtHourLabel, fmtRange, minutesOfDay } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { touchScreen } from "@/shared/utils/touchScreen";
import { useCanChangeMeeting } from "../../shared/meetings/meetingsApi";
import { blockedHours, checkLog, clamp, companyNow, DAY, DAY_OFF_HOURS, isoAt, movesFor, rangeFor, spanOn, wholeOn, workHoursOf, type Moves, type Span } from "./day";
import DayTrack, { type TrackEntry, type TrackMeeting } from "./DayTrack";
import { BOX, dayModel, type Block, type DayTask, type Stuck } from "./dragModel";
import { useDomainSettings, useMyDay, useMyProjects, useMySchedule, useMyWorkSites, useOvertimeFor, useResizeMeeting } from "./workApi";

type Mode = "draw" | "l" | "r" | "move" | "task-press" | "task" | "task-l" | "task-r" | "mtg-l" | "mtg-r";

/** How long a finger rests on a logged task before Delete is offered, and how far it may wander meanwhile (px). */
const HOLD_MS = 500;
const HOLD_SLACK = 8;

/** A refusal's id on the track: apart from the entries' and from the waiting hours' (negative too). */
const refusedId = (r: { id: number }) => -1e9 - r.id;

/** What is being dragged, and where it is so far. */
type Drag = {
    mode: Mode;
    s: number;
    e: number;
    swaps: Moves;
    id?: number;
    // drawing a new box
    a?: number;
    cur?: number;
    lo?: number;
    hi?: number;
    fromTask?: boolean;
    // carrying
    grab?: number;
    m0?: number;
    lastSwap?: number | null;
    /** The carried block's full length: it shrinks to fit a short gap and grows back up to this. */
    full?: number;
    // pushing
    swaps0?: Moves;
    base?: Block[];
    box?: Span | null;
    // a meeting's ends
    s0?: number;
    e0?: number;
    stuck?: Stuck;
};

type DragDayProps = {
    date: string;
    startMin: number;
    duration: number;
    projectId: number | null;
    /** The entry being edited: left off the timeline, drawn as the box instead. */
    ignoreId?: number | null;
    /** Logged tasks the box traded places with, or pushed along: saved with the log. */
    swaps: Moves;
    onChange: (startMin: number, duration: number, swaps?: Moves) => void;
    /** Logged tasks deleted on the timeline, in the order they were: only hidden until the log is saved. */
    deleted: number[];
    onDeleted: (ids: number[]) => void;
};

/**
 * The one way to pick a time on a timeline, wherever work is logged (the prototype's UI.DragDay). Press on
 * free time and drag to draw the entry; pressing on a logged task starts it where that task ends. Logged
 * tasks can be moved and resized (pushing their neighbours), and meetings' ends dragged. A logged task is
 * deleted from its right-click menu (on a phone, by holding a finger on it), or by selecting it (a click, or
 * Enter) and pressing Delete: it only leaves the timeline, Ctrl+Z brings it back, and it is deleted when the log
 * is saved.
 */
export default function DragDay({ date, startMin, duration, projectId, ignoreId, swaps, onChange, deleted, onDeleted }: DragDayProps) {
    const { today, minute: nowMin } = companyNow();
    const isToday = date === today;
    const day = useMyDay(date);
    const schedule = useMySchedule(date);
    const settings = useDomainSettings("design").data;
    const resize = useResizeMeeting();
    // the time being drawn takes the colour of the project it is logged on
    const projects = useMyProjects().data, sites = useMyWorkSites().data;
    const selTint = [...(projects ?? []), ...(sites ?? [])].find((p) => p.id === projectId)?.tint;
    const canChangeMeeting = useCanChangeMeeting();
    const [drag, setDrag] = useState<Drag | null>(null);
    const [selected, setSelected] = useState<number | null>(null);
    const [menu, setMenu] = useState<{ id: number; x: number; y: number } | null>(null);
    // a finger resting on a logged task: where it went down, and the timer that offers Delete
    const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const rootRef = useRef<HTMLDivElement>(null);
    // the new box's own length: squeezed into a short gap it gets shorter, and grows back to this in a roomier one,
    // until its length is set some other way (typed, drawn, stretched)
    const boxFull = useRef(duration);
    // where the new box was before any logged task moved: "Put back" returns it there too, so it never ends up
    // over a task that went back
    const boxBefore = useRef({ s: startMin, d: duration });
    useEffect(() => {
        if (Object.keys(swaps).length === 0) boxBefore.current = { s: startMin, d: duration };
    }, [swaps, startMin, duration]);
    // and before any logged task was deleted: "Bring them back" returns it there, clear of the tasks that come back
    const boxBeforeDelete = useRef({ s: startMin, d: duration });
    useEffect(() => {
        if (deleted.length === 0) boxBeforeDelete.current = { s: startMin, d: duration };
    }, [deleted, startMin, duration]);
    const squeezed = useRef(false);
    useEffect(() => {
        if (squeezed.current) squeezed.current = false;
        else boxFull.current = duration;
    }, [duration]);

    const scheduleDay = schedule.data?.day;
    const workHours = workHoursOf(scheduleDay);
    const list = (day.data?.entries ?? []).filter((e) => e.id !== ignoreId && !deleted.includes(e.id));
    // hours waiting for approval (the logger's department isn't on that project, or a day of their time off): they hold
    // their time, faded and locked;
    // their ids are negative so they never stand for an entry
    const waiting = day.data?.waiting ?? [];
    // refused hours that can't be logged again hold their time the same way
    const refused = blockedHours(day.data);
    const tasks: DayTask[] = [
        ...list.map((e) => ({ id: e.id, span: spanOn(e, date), whole: wholeOn(e, date), locked: !e.canEdit })),
        ...waiting.map((w) => ({ id: -w.id, span: spanOn(w, date), whole: wholeOn(w, date), locked: true })),
        ...refused.map((r) => ({ id: refusedId(r), span: spanOn(r, date), whole: wholeOn(r, date), locked: true })),
    ];

    const taskMode = drag != null && (drag.mode === "task" || drag.mode === "task-l" || drag.mode === "task-r");
    const mtgMode = drag != null && (drag.mode === "mtg-l" || drag.mode === "mtg-r");
    let live: Moves = drag ? drag.swaps : swaps;
    if (taskMode) live = { ...live, [drag.id!]: { s: drag.s, e: drag.e } };

    // the day's meetings ride along the top; they don't block logging, and their ends can be dragged
    const meetings = (day.data?.meetings ?? []).map((m) => {
        const s0 = dayKey(m.startsAt) === date ? minutesOfDay(m.startsAt) : 0;
        const e0 = dayKey(m.endsAt) === date ? minutesOfDay(m.endsAt) || DAY : DAY;
        const x = { m, s: s0, e: e0, s0, e0 };
        if (mtgMode && drag.id === m.id) Object.assign(x, { s: drag.s, e: drag.e });
        return x;
    });

    // the person's working hours that day, in whole hours (a day off: 7 AM to 9 PM), stretched to what is logged
    // and the meetings
    let r = rangeFor(tasks.map((t) => t.span), workHours ? [Math.floor(workHours.s / 60) * 60, Math.ceil(workHours.e / 60) * 60] : DAY_OFF_HOURS);
    for (const x of meetings) r = [Math.min(r[0], Math.floor(x.s0 / 60) * 60), Math.max(r[1], Math.ceil(x.e0 / 60) * 60)];
    // keep the entry being edited in view, even at 6 AM or late at night
    r = [Math.min(r[0], Math.floor(startMin / 60) * 60), Math.max(r[1], Math.min(DAY, Math.ceil((startMin + duration) / 60) * 60))];
    // today, once the working day is over, up to now, so the evening's overtime can be drawn (as on the Today card)
    if (isToday && nowMin > r[1]) r = [r[0], Math.min(DAY, Math.ceil(nowMin / 60) * 60)];
    const limit = isToday && !settings?.allowFutureEntries ? Math.min(nowMin, r[1]) : r[1];
    const selNow = { s: startMin, e: startMin + duration };
    const model = dayModel({ tasks, range: r, limit, workHours, box: duration > 0 ? selNow : null, live });
    const { spans, WD } = model;

    function rawMin(ev: { clientX: number }) {
        const rect = trackRef.current!.getBoundingClientRect();
        const f = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
        return r[0] + f * (r[1] - r[0]);
    }

    function removeTask(id: number) {
        const e = list.find((x) => x.id === id);
        if (!e) return;
        if (!e.canEdit) {
            toast({ text: "That log can no longer be changed", sub: "It is past the edit window set by your admin.", icon: "lock" });
            return;
        }
        tip.hide();
        setSelected(null);
        // nothing is sent: the log is deleted with the save
        onDeleted([...deleted, id]);
        if (swaps[id]) {
            const rest = { ...swaps };
            delete rest[id];
            onChange(startMin, duration, rest);
        }
        // keep the keyboard somewhere sensible: the next task, or the new log
        setTimeout(() => {
            const el = trackRef.current?.querySelector<HTMLElement>("[data-eid]") ?? trackRef.current?.querySelector<HTMLElement>(".dt-sel");
            el?.focus();
        }, 0);
    }

    // Ctrl+Z brings back the last log deleted, until the log is saved. A text field undoes its own typing, and
    // only the topmost window answers (the home page's timeline stays put under an open Log work).
    const undoDelete = useEffectEvent((ev: globalThis.KeyboardEvent) => {
        if (!deleted.length || !(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey || ev.key.toLowerCase() !== "z") return;
        const t = ev.target as HTMLElement | null;
        if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
        const layers = document.querySelectorAll(".scrim");
        const top = layers[layers.length - 1];
        if (top ? !top.contains(rootRef.current) : !!rootRef.current?.closest(".scrim")) return;
        ev.preventDefault();
        onDeleted(deleted.slice(0, -1));
    });
    useEffect(() => {
        const onKey = (ev: globalThis.KeyboardEvent) => undoDelete(ev);
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, []);
    const gone = deleted.map((id) => day.data?.entries.find((e) => e.id === id)).filter((e) => e != null);

    function resizeMeeting(id: number, s0: number, e0: number, s1: number, e1: number) {
        if (s0 === s1 && e0 === e1) return;
        const m = meetings.find((x) => x.m.id === id)?.m;
        if (!m) return;
        const save = (s: number, e: number) => ({ id, body: { topic: m.topic, description: m.description, startsAt: isoAt(date, s), endsAt: isoAt(date, e) } });
        resize.mutate(save(s1, e1), {
            onSuccess: () => toast({
                text: `Meeting now ${fmtRange(isoAt(date, s1), isoAt(date, e1))}`, sub: `${m.topic || "Meeting"} · ${fmtDur(e1 - s1)}`, icon: "calendar",
                actionLabel: "Undo", action: () => resize.mutate(save(s0, e0)),
            }),
            onError: (err) => toast({ text: "The meeting didn't move", sub: errorMessage(err), icon: "alert" }),
        });
    }

    function commitTask(d: Drag) {
        const mv = { ...d.swaps };
        const original = tasks.find((t) => t.id === d.id)!.span;
        if (original.s === d.s && original.e === d.e) delete mv[d.id!];
        else mv[d.id!] = { s: d.s, e: d.e };
        // the new box may have traded places with the task
        onChange(d.box ? d.box.s : startMin, d.box ? d.box.e - d.box.s : duration, mv);
    }

    /** The editable logged task an event happened on. */
    const taskOf = (target: EventTarget) => (target as HTMLElement).closest<HTMLElement>("[data-eid]");

    function select(ev: MouseEvent<HTMLDivElement>) {
        const el = taskOf(ev.target);
        if (!el) return;
        setSelected(Number(el.getAttribute("data-eid")));
        el.focus();
    }

    /** The menu with Delete, at the pointer; whatever the press would have done is dropped. */
    function offerDelete(id: number, x: number, y: number) {
        setDrag(null);
        tip.hide();
        setMenu({ id, x, y });
    }

    function cancelPress() {
        if (press.current) clearTimeout(press.current.timer);
        press.current = null;
    }

    // a right-click, or a long press where the browser makes one of it (Android)
    function openMenu(ev: MouseEvent<HTMLDivElement>) {
        const el = taskOf(ev.target);
        if (!el) return;
        ev.preventDefault();
        cancelPress();
        offerDelete(Number(el.getAttribute("data-eid")), ev.clientX, ev.clientY);
    }

    // the selection goes with the focus, so Delete never removes a task the person has moved away from
    function blur(ev: FocusEvent<HTMLDivElement>) {
        if (selected == null) return;
        const next = ev.relatedTarget as HTMLElement | null;
        if (!next || Number(taskOf(next)?.getAttribute("data-eid")) !== selected) setSelected(null);
    }

    function down(ev: PointerEvent<HTMLDivElement>) {
        if (ev.button !== 0) return;
        cancelPress();
        if (menu) setMenu(null);
        const t = ev.target as HTMLElement;
        // a mouse press would focus the task or box the browser's way, scrolling the window to it: it is focused here
        // without scrolling instead, so the window stays put under the pointer
        if (ev.pointerType === "mouse") {
            ev.preventDefault();
            ((t.closest("[data-eid]") ?? t.closest(".dt-sel") ?? ev.currentTarget) as HTMLElement).focus({ preventScroll: true });
        }
        if (selected != null && Number(taskOf(t)?.getAttribute("data-eid")) !== selected) setSelected(null);
        const handle = t.closest("[data-h]");
        const onBox = t.closest(".dt-sel");
        // an end of a meeting: resize the meeting
        const mh = t.closest("[data-mh]");
        if (mh) {
            ev.preventDefault();
            ev.currentTarget.setPointerCapture?.(ev.pointerId);
            const id = Number(mh.closest("[data-mid]")!.getAttribute("data-mid"));
            const mm = meetings.find((x) => x.m.id === id);
            if (mm) setDrag({ mode: mh.getAttribute("data-mh") === "l" ? "mtg-l" : "mtg-r", id, s: mm.s, e: mm.e, s0: mm.s, e0: mm.e, swaps });
            return;
        }
        // no capture: the drag still works while the pointer stays on the track
        ev.currentTarget.setPointerCapture?.(ev.pointerId);
        const m = rawMin(ev);
        // an edge of a logged task: stretch or shrink it
        const inTask = handle?.closest("[data-eid]");
        if (handle && inTask) {
            const id = Number(inTask.getAttribute("data-eid"));
            const sp = spans.find((x) => x.id === id);
            if (sp && sp.whole && !sp.locked) {
                setDrag({ mode: handle.getAttribute("data-h") === "l" ? "task-l" : "task-r", id, s: sp.s, e: sp.e, swaps, swaps0: swaps, base: model.blocksNow(swaps), box: null });
            }
            return;
        }
        // an edge of the box
        if (handle && duration > 0) {
            setDrag({ mode: handle.getAttribute("data-h") === "l" ? "l" : "r", s: selNow.s, e: selNow.e, s0: selNow.s, e0: selNow.e, swaps, swaps0: swaps });
            return;
        }
        // the box itself: carry it along
        if (onBox && duration > 0) {
            setDrag({ mode: "move", grab: m - selNow.s, s: selNow.s, e: selNow.e, swaps, lastSwap: null, full: Math.max(boxFull.current, duration) });
            return;
        }
        // a logged task: dragging moves it; a plain click starts the new box after it
        const onTask = t.closest("[data-eid]");
        if (onTask) {
            const id = Number(onTask.getAttribute("data-eid"));
            const sp = spans.find((x) => x.id === id);
            if (sp && sp.whole && !sp.locked) {
                const saved = tasks.find((x) => x.id === id)!.span;
                setDrag({ mode: "task-press", id, m0: m, grab: m - sp.s, s: sp.s, e: sp.e, swaps, lastSwap: null, full: saved.e - saved.s, box: duration > 0 ? selNow : null });
                if (ev.pointerType !== "mouse") {
                    // a finger held still offers Delete, as there is no right-click. No mouse events follow this
                    // touch, so the menu isn't closed again by the same finger
                    ev.preventDefault();
                    const { clientX: x, clientY: y } = ev;
                    press.current = { x, y, timer: setTimeout(() => { press.current = null; offerDelete(id, x, y); }, HOLD_MS) };
                }
                return;
            }
        }
        // anywhere else: draw a new box
        const pressed = model.magnet(m), a = model.anchorAt(pressed), g = model.gapAround(a);
        if (a >= limit || g[1] - a < 5) {
            toast({
                text: a >= limit ? (a === pressed ? "That time hasn't happened yet" : "That task runs up to now - nothing to add after it yet") : "There is no free time right after that task",
                icon: "info",
            });
            return;
        }
        setDrag({ mode: "draw", s: 0, e: 0, a, cur: a, lo: a === pressed ? g[0] : a, hi: g[1], fromTask: a !== pressed, swaps });
    }

    function move(ev: PointerEvent<HTMLDivElement>) {
        if (press.current && Math.hypot(ev.clientX - press.current.x, ev.clientY - press.current.y) > HOLD_SLACK) cancelPress();
        if (!drag) return;
        const m = rawMin(ev), d = drag;
        const st = d.stuck ?? {};
        let next: Drag | null = null;
        if (d.mode === "draw") {
            const sd = model.stickTo(st.cur, m, model.edgesOf(spans));
            next = { ...d, cur: clamp(sd.v, d.lo!, d.hi!), stuck: { cur: sd.stuck } };
        } else if (d.mode === "l" || d.mode === "r") {
            // the box's edge runs through free time and into the task next to it, which gets shorter (and grows back);
            // it holds at the working day's edges and where that task began
            const sr = model.stickTo(st.edge, m, model.edgesOf(model.spansWith(d.swaps0!)));
            const rb = model.stretchBox(d.swaps0!, { s: d.s0!, e: d.e0! }, d.mode, sr.v);
            next = { ...d, stuck: { edge: sr.stuck }, s: rb.s, e: rb.e, swaps: rb.swaps };
        } else if (d.mode === "move" || d.mode === "task-press" || d.mode === "task") {
            // the new box or a logged task: anywhere there is room, past the others, trading places with what it lands on
            if (d.mode === "task-press" && Math.abs(m - d.m0!) < 5) return;
            const box = d.mode === "move";
            const base: Drag = box ? d : { ...d, mode: "task" };
            const moved = model.carryBlock({
                id: box ? BOX : d.id!, grab: d.grab!, s: d.s, e: d.e, full: d.full ?? d.e - d.s, swaps: d.swaps,
                box: box ? null : d.box ?? null, lastSwap: d.lastSwap ?? null,
            }, m);
            next = moved ? { ...base, s: moved.s, e: moved.e, swaps: moved.swaps, box: box ? d.box : moved.box, lastSwap: moved.lastSwap } : base;
        } else if (d.mode === "mtg-l" || d.mode === "mtg-r") {
            const sm = model.stickTo(st.edge, m, WD);
            const nm = d.mode === "mtg-l" ? { s: clamp(sm.v, r[0], d.e - 5), e: d.e } : { s: d.s, e: clamp(sm.v, d.s + 5, r[1]) };
            next = { ...d, ...nm, stuck: { edge: sm.stuck } };
        } else if (d.mode === "task-l" || d.mode === "task-r") {
            const sk = model.stickTo(st.edge, m, WD);
            const rt = model.pushEdge(d.base!, d.id!, d.mode === "task-l" ? "l" : "r", sk.v);
            next = { ...d, stuck: { edge: sk.stuck } };
            if (rt) {
                const wt = model.withPush(d.swaps0!, rt);
                Object.assign(next, { s: rt.s, e: rt.e, swaps: wt.swaps, box: wt.box });
            }
        }
        if (next) setDrag(next);
    }

    function up() {
        cancelPress();
        if (!drag) return;
        const d = drag;
        setDrag(null);
        if (d.mode === "mtg-l" || d.mode === "mtg-r") return resizeMeeting(d.id!, d.s0!, d.e0!, d.s, d.e);
        if (d.mode === "task-press") {
            // a click, not a drag: the task is selected (Delete then removes it), and the new box goes right after
            // it, keeping its length where it fits
            setSelected(d.id!);
            const ga = model.gapAround(d.e);
            if (d.e < limit && ga[1] - d.e >= 5) onChange(d.e, Math.max(5, Math.min(duration || 60, ga[1] - d.e)), d.swaps);
            else toast({ text: d.e >= limit ? "That task runs up to now, so there is nothing to add after it yet" : "There is no free time right after that task", icon: "info" });
            return;
        }
        if (d.mode === "task") return commitTask(d);
        if (d.mode === "task-l" || d.mode === "task-r") {
            const sw = { ...d.swaps, [d.id!]: { s: d.s, e: d.e } };
            return onChange(d.box ? d.box.s : startMin, d.box ? d.box.e - d.box.s : duration, model.tidy(sw));
        }
        if (d.mode === "l" || d.mode === "r") return onChange(d.s, d.e - d.s, model.tidy(d.swaps));
        if (d.mode === "draw") {
            const s = Math.min(d.a!, d.cur!), e = Math.max(d.a!, d.cur!);
            if (e - s >= 5) onChange(s, e - s, d.swaps);
            // a click on a task without dragging: the next log starts right after it
            else if (d.fromTask) onChange(d.a!, Math.max(5, Math.min(duration, d.hi! - d.a!)), d.swaps);
            return;
        }
        // the box carried (mode "move"): a squeeze into a short gap keeps its full length for later
        if (d.e - d.s !== duration) squeezed.current = true;
        onChange(d.s, d.e - d.s, model.tidy(d.swaps));
    }

    // Keyboard: Tab to the box or a logged task, then ← → move it five minutes (Ctrl: fifteen);
    // Shift + ← → changes its end, Alt + ← → its start. Enter selects a logged task and Delete removes it.
    function key(ev: KeyboardEvent<HTMLDivElement>) {
        const k = ev.key, t = ev.target as HTMLElement;
        const mEl = t.closest("[data-mid]");
        if (mEl) {
            if ((k !== "ArrowLeft" && k !== "ArrowRight") || !(ev.shiftKey || ev.altKey)) return;
            ev.preventDefault();
            const mx = meetings.find((x) => x.m.id === Number(mEl.getAttribute("data-mid")));
            if (!mx) return;
            const stp = (k === "ArrowRight" ? 1 : -1) * (ev.ctrlKey || ev.metaKey ? 15 : 5);
            if (ev.shiftKey) resizeMeeting(mx.m.id, mx.s, mx.e, mx.s, clamp(mx.e + stp, mx.s + 5, r[1]));
            else resizeMeeting(mx.m.id, mx.s, mx.e, clamp(mx.s + stp, r[0], mx.e - 5), mx.e);
            return;
        }
        if (k === "Enter" || k === " ") {
            const el = taskOf(t);
            if (el) {
                ev.preventDefault();
                setSelected(Number(el.getAttribute("data-eid")));
            }
            return;
        }
        if (k === "Delete" || k === "Backspace") {
            const id = Number(taskOf(t)?.getAttribute("data-eid"));
            if (id && id === selected) {
                ev.preventDefault();
                removeTask(id);
            }
            return;
        }
        if (k !== "ArrowLeft" && k !== "ArrowRight") return;
        const step = (k === "ArrowRight" ? 1 : -1) * (ev.ctrlKey || ev.metaKey ? 15 : 5);
        const kind = ev.shiftKey ? "end" : ev.altKey ? "start" : "move";
        const taskEl = t.closest("[data-eid]");
        if (taskEl) {
            const id = Number(taskEl.getAttribute("data-eid"));
            const sp = spans.find((x) => x.id === id);
            if (!sp || !sp.whole || sp.locked) return;
            ev.preventDefault();
            if (kind === "move") {
                const n = model.carryTask({ id, grab: 0, s: sp.s, e: sp.e, swaps }, sp.s + step, true);
                if (n) commitTask({ mode: "task", id, swaps, ...n });
                return;
            }
            const rk = model.pushEdge(model.blocksNow(swaps), id, kind === "start" ? "l" : "r", (kind === "start" ? sp.s : sp.e) + step);
            if (!rk) return;
            const wk = model.withPush(swaps, rk);
            wk.swaps[id] = { s: rk.s, e: rk.e };
            onChange(wk.box ? wk.box.s : startMin, wk.box ? wk.box.e - wk.box.s : duration, model.tidy(wk.swaps));
            return;
        }
        if (!t.closest(".dt-sel") || !(duration > 0)) return;
        ev.preventDefault();
        if (kind === "move") {
            const n = model.carry({ grab: 0, s: selNow.s, e: selNow.e, swaps, lastSwap: null }, selNow.s + step, true);
            if (n) onChange(n.s, n.e - n.s, n.swaps);
            return;
        }
        const rb = model.stretchBox(swaps, selNow, kind === "start" ? "l" : "r", (kind === "start" ? selNow.s : selNow.e) + step);
        if (rb.s !== selNow.s || rb.e !== selNow.e) onChange(rb.s, rb.e - rb.s, rb.swaps);
    }

    const sel: Span = drag && taskMode && drag.box ? drag.box
        : !drag || taskMode || mtgMode || drag.mode === "task-press" ? selNow
            : drag.mode === "draw" ? { s: Math.min(drag.a!, drag.cur!), e: Math.max(drag.a!, drag.cur!) }
                : { s: drag.s, e: drag.e };
    // while a logged task is carried, the label describes that task instead of the new box
    const carrying = taskMode ? list.find((e) => e.id === drag.id) : undefined;
    const sizingMtg = mtgMode ? meetings.find((x) => x.m.id === drag.id) : undefined;
    const lab = carrying || sizingMtg ? { s: drag!.s, e: drag!.e } : sel;
    const len = lab.e - lab.s;
    const { preview } = useOvertimeFor(len > 0 && !sizingMtg
        ? { startedAt: isoAt(date, lab.s), endedAt: isoAt(date, lab.e), entryId: carrying ? carrying.id : ignoreId ?? null, moves: movesFor(date, live), deletes: deleted }
        : null);
    const ot = preview?.overtimeMinutes ?? 0;
    const bad = !drag && !!checkLog({
        projectId: projectId ?? -1, day: date, startMin: sel.s, duration: sel.e - sel.s, others: list, moves: swaps, ignoreId,
        allowFuture: !!settings?.allowFutureEntries, allowOverlap: !!settings?.allowOverlap, refused,
    });
    const nSwapped = Object.keys(live).length;

    // the label sits over the box: centred, or lined up with its outer edge near either end of the day
    const pctOf = (m: number) => clamp(((m - r[0]) / (r[1] - r[0])) * 100, 0, 100);
    const mid = (pctOf(lab.s) + pctOf(lab.e)) / 2;
    const labelPos = mid < 30 ? { left: `${pctOf(lab.s)}%`, transform: "none" }
        : mid > 70 ? { left: `${pctOf(lab.e)}%`, transform: "translateX(-100%)" }
            : { left: `${mid}%` };
    const verb = !drag ? null : drag.mode === "move" ? "move" : drag.mode === "draw" ? "plus" : "resize";
    let held: number | null = null;
    if (drag?.stuck) for (const v of Object.values(drag.stuck)) if (v != null && WD.includes(v)) held = v;

    const shown: TrackEntry[] = list.map((e) => {
        const at = live[e.id];
        const sp = at ?? spanOn(e, date);
        return {
            id: e.id, s: sp.s, e: sp.e, description: e.description, projectTitle: e.project.title, tint: e.project.tint, locked: !e.canEdit, moved: !!at,
            range: at ? fmtRange(isoAt(date, at.s), isoAt(date, at.e)) : fmtRange(e.startedAt, e.endedAt), overtime: e.overtimeMinutes,
        };
    });
    for (const w of waiting) {
        const sp = spanOn(w, date);
        shown.push({ id: -w.id, s: sp.s, e: sp.e, description: w.description || "Hours waiting", projectTitle: w.projectTitle, locked: true, pending: true,
            pendingWhy: w.dayOff ? "a day of your time off" : "your department isn't on the project", range: fmtRange(w.startedAt, w.endedAt), overtime: 0 });
    }
    for (const r of refused) {
        const sp = spanOn(r, date);
        shown.push({ id: refusedId(r), s: sp.s, e: sp.e, description: r.description || r.project.title, projectTitle: r.project.title, locked: true,
            refused: r.reason, range: fmtRange(r.startedAt, r.endedAt), overtime: 0 });
    }
    // a phone has no right-click and usually no keyboard: it holds to delete, and the keyboard's help is left out
    const touch = touchScreen();
    const trackMeetings: TrackMeeting[] = meetings.map((x) => ({
        id: x.m.id, s: x.s, e: x.e, topic: x.m.topic, projectTitle: x.m.project?.title ?? "General meeting", setBy: x.m.createdBy?.name ?? null,
        range: fmtRange(isoAt(date, x.s), isoAt(date, x.e)), editable: canChangeMeeting(x.m),
    }));

    return (
        <div ref={rootRef} className={cx("dd", drag && "dragging", drag && `dd-${drag.mode}`, meetings.length > 0 && "has-mtg")}>
            <div className="dd-label-row">
                {len > 0 ? (
                    <span className={cx("dd-label", drag && drag.mode !== "task-press" && "dd-live", carrying && "dd-task", sizingMtg && "dd-mtg", bad && "bad")} style={labelPos}>
                        {carrying ? <span className="trunc dd-task-name">{carrying.description}</span>
                            : sizingMtg ? <span className="trunc dd-task-name"><Icon name="calendar" /> {sizingMtg.m.topic || "Meeting"}</span>
                                : verb === "plus" ? <Icon name="plus" /> : verb ? <Icon name="clock" /> : null}
                        <b className="mono">{fmtDur(len)}</b>
                        <span className="mono">{fmtRange(isoAt(date, lab.s), isoAt(date, lab.e))}</span>
                        {ot > 0 && <span className="dd-ot">{fmtDur(ot)} overtime</span>}
                        {held != null && <span className="dd-held" title="Pull further to break free">held at {fmtHourLabel(held)}</span>}
                    </span>
                ) : <span className="dd-hint">Press on free time and drag</span>}
            </div>
            <DayTrack big lo={r[0]} hi={r[1]} workHours={workHours} entries={shown} meetings={trackMeetings} nowMin={isToday ? nowMin : null}
                sel={sel} selBad={bad} selTint={selTint} selected={selected} editable held={held} ref={trackRef} onPointerDown={down} onPointerMove={move} onPointerUp={up}
                onDoubleClick={select} onContextMenu={openMenu} onKeyDown={key} onBlur={blur} />
            {menu && (
                <ContextMenu x={menu.x} y={menu.y} label="Logged task" onClose={() => setMenu(null)}>
                    <button type="button" role="menuitem" className="pop-item danger" onClick={() => { setMenu(null); removeTask(menu.id); }}>
                        <Icon name="trash" />Delete this log
                    </button>
                </ContextMenu>
            )}
            {/* hidden while dragging but still taking its room, so the window doesn't get shorter and jump */}
            {gone.length > 0 && (
                <div className="dd-swapped" style={drag ? { visibility: "hidden" } : undefined}>
                    <Icon name="trash" />
                    <span className="grow">
                        {gone.length === 1 ? `“${gone[0].description}” is deleted` : `${gone.length} logged tasks are deleted`} when you save this log
                        {gone.length > 1 ? `: ${gone.map((e) => e.description).join("; ")}` : ""}.
                        {!touch && <> <kbd>Ctrl</kbd> + <kbd>Z</kbd> brings {gone.length === 1 ? "it" : "the last one"} back.</>}
                    </span>
                    <button type="button" className="link" onClick={() => { onDeleted([]); onChange(boxBeforeDelete.current.s, boxBeforeDelete.current.d, swaps); }}>Bring {gone.length === 1 ? "it" : "them"} back</button>
                </div>
            )}
            {/* the moved tasks show where they go on the track: only the way back is offered (what moves is in its tip) */}
            {nSwapped > 0 && (
                <div className="dd-putback" style={drag ? { visibility: "hidden" } : undefined}>
                    <button type="button" className="btn btn-sm" onClick={() => onChange(boxBefore.current.s, boxBefore.current.d, {})}
                        title={`Moves when you save: ${list.filter((e) => live[e.id]).map((e) => `${e.description} → ${fmtRange(isoAt(date, live[e.id].s), isoAt(date, live[e.id].e))}`).join("; ")}`}>
                        <Icon name="refresh" />Put {nSwapped === 1 ? "the moved task" : `the ${nSwapped} moved tasks`} back
                    </button>
                </div>
            )}
        </div>
    );
}
