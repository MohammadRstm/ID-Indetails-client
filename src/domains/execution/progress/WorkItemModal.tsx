import { loadFailed } from "@/api/queryState";
import { Kpi } from "@/shared/components/Data/Kpi";
import { Badge } from "@/shared/components/Data/Pills";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import Modal from "@/shared/components/Overlays/Modal";
import { fmtDateY } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import type { Project } from "../../shared/projects/projectsApi";
import { useSiteProgressHistory, type SiteWorkItem, type WorkItemReport } from "./siteProgressApi";
import { daysText, ITEM_STATE, weightText } from "./siteTimeline";

/** One of a site's work types: where it is against its plan, and every percentage said for it, by whom and when. */
export default function WorkItemModal({ project, item, closed, onCorrect, onClose }: {
    project: Project; item: SiteWorkItem; closed: boolean; onCorrect?: () => void; onClose: () => void;
}) {
    const history = useSiteProgressHistory(project.id);
    const reports = history.data?.reports.filter((r) => r.workItemId === item.id).reverse();
    const state = ITEM_STATE[item.state];
    return (
        <Modal size="lg" title={item.workType.name} sub={project.title} onClose={onClose}
            headTools={!closed && <Badge className={state.badge}>{state.label}</Badge>}
            foot={
                <>
                    <div className="grow" />
                    <button className="btn" onClick={onClose}>Close</button>
                    {onCorrect && <button className="btn btn-primary" onClick={onCorrect}><Icon name="edit" />Correct its percentage</button>}
                </>
            }>
            <div className="kpis">
                <Kpi label="Done" value={`${item.progressPct}%`}
                    sub={!closed && item.plannedPct != null && <span className="muted">{item.plannedPct}% planned by today</span>} />
                <Kpi label="Deadline" value={fmtDateY(item.deadline)}
                    sub={!closed && item.state !== "done" && <span className={item.daysLeft < 0 ? "down" : "muted"}>{daysText(item.daysLeft)}</span>} />
                <Kpi label="Start" value={item.startedOn ? fmtDateY(item.startedOn) : "-"}
                    sub={!item.startsOn && <span className="muted">{item.startedOn ? "its first hours or progress" : "no start set"}</span>} />
                <Kpi label="Part of the site" value={weightText(item.weight)} />
            </div>
            <div className="label mt">How it moved</div>
            {loadFailed(history) ? <LoadError error={history.error} retry={() => history.refetch()} what="how it moved" />
                : !reports ? <SkeletonLines lines={3} />
                    : reports.length === 0 ? <p className="muted">Nothing said of it yet.</p> : (
                        <ol className="pay-hist" aria-label="How it moved">
                            {reports.map((r) => (
                                <li key={`${r.at}-${r.kind}-${r.progressPct}`} className="pay-hist-row">
                                    <div className="row" style={{ justifyContent: "space-between", gap: 12 }}>
                                        <b>{moved(r)}</b>
                                        <span className="muted" style={{ fontSize: 12 }}>{fmtDateY(r.at)} · {r.by.name}</span>
                                    </div>
                                    {r.reason && <div style={{ fontSize: 13, overflowWrap: "anywhere" }}>{r.reason}</div>}
                                </li>
                            ))}
                        </ol>
                    )}
        </Modal>
    );
}

function moved(r: WorkItemReport): string {
    if (r.kind === "start") return `${r.previousPct == null ? "Put" : "Put back"} on the site at ${r.progressPct}%`;
    const from = r.previousPct ?? 0;
    // a log says how far the work is, never how long it took
    if (r.kind === "work") return from === r.progressPct ? `Work logged, still ${r.progressPct}%` : `Work logged: from ${from}% to ${r.progressPct}%`;
    return `Corrected from ${from}% to ${r.progressPct}%`;
}
