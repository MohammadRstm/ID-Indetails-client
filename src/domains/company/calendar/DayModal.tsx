import { useNavigate } from "react-router";
import { loadFailed } from "@/api/queryState";
import { canOpen } from "@/app/routing/routeTable";
import { usePermissions } from "@/app/permissions/usePermissions";
import { ProjectTile } from "@/shared/components/Data/Bits";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import Modal from "@/shared/components/Overlays/Modal";
import { plural } from "@/shared/format/labels";
import { fmtDayDateY, fmtDurShort, fmtH, fmtTime } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { useCalendarDay, type CalendarProject } from "./companyCalendarApi";

/**
 * A day of the company calendar in full: its holiday, the hours per department, and each project worked on with the
 * people who logged it, the department they logged it in, and every entry's times.
 */
export default function DayModal({ day, onClose }: { day: string; onClose: () => void }) {
    const data = useCalendarDay(day);
    const d = data.data;
    const people = d ? new Set(d.projects.flatMap((p) => p.people.map((x) => x.id))).size : 0;
    const sub = !d ? "Loading the day…"
        : d.minutes === 0 ? (d.holiday ? `${d.holiday}: a paid day off` : "No hours logged")
            : `${fmtH(d.minutes)} by ${plural(people, "person", "people")} on ${plural(d.projects.length, "project")}`;

    return (
        <Modal title={fmtDayDateY(day)} sub={sub} size="lg" onClose={onClose}>
            {loadFailed(data) ? <LoadError error={data.error} retry={() => data.refetch()} what="the day" />
                : !d ? <SkeletonLines lines={6} />
                    : (
                        <div className="cc-dayview">
                            {d.holiday && <div className="banner cc-holiday-banner"><Icon name="sun" /><span><b>{d.holiday}</b>: a company holiday, paid for everyone who works that day.</span></div>}
                            {d.minutes === 0 ? <p className="muted">Nobody logged hours on this day.</p> : (
                                <>
                                    <div className="cc-depts" aria-label="Hours by department">
                                        {d.departments.map((x) => (
                                            <span key={x.name ?? ""} className="cc-dept">
                                                <b>{x.name ?? "No department"}</b>
                                                <span className="mono">{fmtH(x.minutes)}</span>
                                                <span className="muted">{plural(x.people, "person", "people")}</span>
                                            </span>
                                        ))}
                                    </div>
                                    {d.projects.map((p) => <ProjectBlock key={p.id} project={p} onLeave={onClose} />)}
                                </>
                            )}
                        </div>
                    )}
        </Modal>
    );
}

function ProjectBlock({ project: p, onLeave }: { project: CalendarProject; onLeave: () => void }) {
    const navigate = useNavigate();
    const open = canOpen(usePermissions(), "design", `projects/${p.id}`);
    return (
        <section className="cc-proj" aria-label={p.title}>
            <div className="cc-proj-head">
                <ProjectTile tint={p.tint} size="sm" />
                <div className="grow trunc">
                    {open
                        ? <button type="button" className="cc-proj-title" title={`Open ${p.title}`} onClick={() => { onLeave(); navigate(`/design/projects/${p.id}`); }}>{p.title}</button>
                        : <b className="cc-proj-title">{p.title}</b>}
                    <div className="muted mono cc-proj-code">{p.code}</div>
                </div>
                <b className="mono">{fmtH(p.minutes)}</b>
            </div>
            <table className="cc-people">
                <thead>
                    <tr><th>Person</th><th>Department</th><th>When</th><th className="num">Hours</th></tr>
                </thead>
                <tbody>
                    {p.people.map((person) => (
                        <tr key={`${person.id}:${person.department ?? ""}`}>
                            <td><b>{person.name}</b></td>
                            <td>{person.department ?? <span className="muted">No department</span>}</td>
                            <td>
                                {person.entries.map((e) => (
                                    <div key={e.id} className="cc-entry">
                                        <span className="mono">{fmtTime(e.startedAt)}–{fmtTime(e.endedAt)}</span>
                                        <span className="muted mono">{fmtDurShort(e.minutes)}</span>
                                        <span className="cc-entry-what">{e.description || "No description"}</span>
                                    </div>
                                ))}
                            </td>
                            <td className="num mono">{fmtH(person.minutes)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </section>
    );
}
