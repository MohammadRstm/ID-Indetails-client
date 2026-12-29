import { useNavigate } from "react-router";
import { loadFailed } from "@/api/queryState";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import Modal from "@/shared/components/Overlays/Modal";
import { plural } from "@/shared/format/labels";
import { addDays, fmtDayDateY } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import DayStory, { type StorySource } from "../../design/projects/history/DayStory";
import { dayStart, type DayItem } from "../../design/projects/history/history";
import { useCalendarDay, type CalendarDay } from "./companyCalendarApi";

type Props = {
    day: string;
    /** The days before and after this one with work, time off or a holiday; null at either end. */
    prev: string | null;
    next: string | null;
    onDay: (key: string) => void;
    onClose: () => void;
};

/**
 * A day of the company calendar as the project Timeline shows a day, across every project and site: a lane per department,
 * each entry a card at its real time in its project's colour. Above it, the day's holiday and who was on time off.
 * A card opens its project's Timeline.
 */
export default function DayModal({ day, prev, next, onDay, onClose }: Props) {
    const navigate = useNavigate();
    const data = useCalendarDay(day);
    const d = data.data;

    // moving to another day keeps the one shown until the new one arrives
    if (!d) {
        return (
            <Modal title={fmtDayDateY(day)} sub="Loading the day…" size="xl" onClose={onClose}>
                {loadFailed(data) ? <LoadError error={data.error} retry={() => data.refetch()} what="the day" /> : <SkeletonLines lines={8} />}
            </Modal>
        );
    }

    const { source, projectOf } = storyOf(d);
    return (
        <DayStory history={source} dayKey={d.day} onClose={onClose}
            projectOf={projectOf}
            onEntry={(id) => { const p = projectOf(id); if (p) { onClose(); navigate(`/${p.domain}/projects/${p.id}?tab=timeline`); } }}
            move={{ prev: prev ? () => onDay(prev) : null, next: next ? () => onDay(next) : null }}
            extra={<DayNotes day={d} />} />
    );
}

/** The day's entries as a day story: one day, its people, and each entry's project. */
function storyOf(d: CalendarDay) {
    const start = dayStart(d.day), end = dayStart(addDays(d.day, 1));
    const projects = new Map<number, { id: number; domain: string; title: string; color: string }>();
    const people = new Map<number, { name: string }>();
    const items: DayItem[] = [];
    for (const p of d.projects) {
        for (const person of p.people) {
            people.set(person.id, { name: person.name });
            for (const e of person.entries) {
                const s = +new Date(e.startedAt), en = +new Date(e.endedAt);
                projects.set(e.id, { id: p.id, domain: p.domain, title: p.title, color: p.tint || "var(--accent)" });
                items.push({
                    entry: { id: e.id, userId: person.id, userName: person.name, team: person.department, description: e.description, start: s, end: en, minutes: e.minutes },
                    s: Math.max(s, start), e: Math.min(en, end), continued: s < start,
                });
            }
        }
    }
    const source: StorySource = { days: [{ key: d.day, items, meetings: [] }], people, color: "var(--accent)", now: Date.now() };
    return { source, projectOf: (id: number) => projects.get(id) };
}

function DayNotes({ day: d }: { day: CalendarDay }) {
    if (!d.holiday && d.timeOff.length === 0) return null;
    return (
        <div className="cc-notes">
            {d.holiday && <div className="banner cc-holiday-banner"><Icon name="sun" /><span><b>{d.holiday}</b>: a company holiday, paid for everyone who works that day.</span></div>}
            {d.timeOff.length > 0 && (
                <div className="banner cc-off-banner" aria-label="On time off">
                    <Icon name="sun" />
                    <span>
                        <b>{plural(d.timeOff.length, "person", "people")} on time off:</b>{" "}
                        {d.timeOff.map((o, i) => (
                            <span key={o.id}>{i > 0 && ", "}{o.name}{o.department ? ` (${o.department})` : ""}{o.paid ? "" : ", unpaid"}</span>
                        ))}
                    </span>
                </div>
            )}
        </div>
    );
}
