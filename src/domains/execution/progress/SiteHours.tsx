import { useState } from "react";
import { loadFailed } from "@/api/queryState";
import Panel from "@/shared/components/Data/Panel";
import Empty from "@/shared/components/Feedback/Empty";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { PersonLine } from "@/shared/components/Identity/People";
import { fmtDur, relDay } from "@/shared/format/time";
import { clickable } from "@/shared/utils/clickable";
import { cx } from "@/shared/utils/cx";
import ContributorDrawer from "../../design/projects/ContributorDrawer";
import EntryModal from "../../design/projects/EntryModal";
import { useProjectWork } from "../../design/projects/projectWorkApi";
import type { Project } from "../../shared/projects/projectsApi";

const WHOLE_SITE = { label: "The whole site" };

/** Who logged hours on the site, and how many (site_hours:view). Never on screen for an employee. */
export default function SiteHours({ project }: { project: Project }) {
    const work = useProjectWork(project.id);
    const [person, setPerson] = useState<number | null>(null);
    const [entry, setEntry] = useState<number | null>(null);
    const w = work.data;
    const total = w && w.totalMinutes > 0;

    return (
        <>
            <Panel className="mt" title="Hours on this site" flush={total}
                sub={total ? "Who put the hours in. Click a person to see what they logged." : undefined}>
                {loadFailed(work) ? <LoadError error={work.error} retry={() => work.refetch()} what="the site's hours" />
                    : !w ? <SkeletonLines lines={3} />
                        : !total ? <Empty art="time" title="No hours logged on this site yet" text="Employees who work in both businesses log them, with the work type and how far along it is." />
                            : (
                                <div className="tbl-wrap">
                                    <table className="tbl tbl-min-sm" aria-label="Hours on this site">
                                        <thead>
                                            <tr>
                                                <th>Employee</th><th className="r">Entries</th>
                                                <th className="r" title="Outside the working day, on a day off, or past what the day asks for">Overtime</th>
                                                <th className="r">Hours</th><th className="r">Share</th><th>Last activity</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {w.contributors.map((c) => (
                                                <tr key={c.userId} className="click" {...clickable(() => setPerson(c.userId))}>
                                                    <td><PersonLine person={{ id: c.userId, name: c.name }} size={26} sub={false} /></td>
                                                    <td className="r num">{c.entries}</td>
                                                    <td className={cx("r mono", c.overtimeMinutes ? "ot-text" : "muted")}>{c.overtimeMinutes ? fmtDur(c.overtimeMinutes) : "-"}</td>
                                                    <td className="r mono" style={{ fontWeight: 600 }}>{fmtDur(c.minutes)}</td>
                                                    <td className="r num">{c.sharePct}%</td>
                                                    <td className="nowrap muted">{relDay(c.lastStartedAt)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        <tfoot>
                                            <tr>
                                                <td><b>Total</b></td>
                                                <td className="r num"><b>{w.entryCount}</b></td>
                                                <td className="r mono">{w.totalOvertimeMinutes ? fmtDur(w.totalOvertimeMinutes) : "-"}</td>
                                                <td className="r mono"><b>{fmtDur(w.totalMinutes)}</b></td>
                                                <td /><td />
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            )}
            </Panel>
            {person != null && (
                <ContributorDrawer projectId={project.id} projectTitle={project.title} personId={person} domain="execution" range={WHOLE_SITE} workQ=""
                    onOpenEntry={setEntry} onClose={() => setPerson(null)} />
            )}
            {entry != null && <EntryModal entryId={entry} overDrawer={person != null} onClose={() => setEntry(null)} />}
        </>
    );
}
