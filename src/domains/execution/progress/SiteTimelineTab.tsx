import { useRef, useState } from "react";
import { loadFailed } from "@/api/queryState";
import type { Schemas } from "@/api/types";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { Banner, Bar } from "@/shared/components/Data/Bits";
import { Kpi } from "@/shared/components/Data/Kpi";
import Panel from "@/shared/components/Data/Panel";
import { Badge } from "@/shared/components/Data/Pills";
import { useWidth } from "@/shared/components/Charts/core";
import Empty from "@/shared/components/Feedback/Empty";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { companyToday, dayKey, fmtDate, fmtDateY } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import type { Project } from "../../shared/projects/projectsApi";
import CorrectWorkItemModal from "./CorrectWorkItemModal";
import SiteHours from "./SiteHours";
import SiteWarnings from "./SiteWarnings";
import { useSiteProgress, useSiteProgressHistory, type SiteProgress } from "./siteProgressApi";
import { barOf, barStart, daysText, ITEM_STATE, monthTicks, overallPath, placeOf, spanOf } from "./siteTimeline";
import WorkItemModal from "./WorkItemModal";
import WorkItemsModal from "./WorkItemsModal";

/**
 * A site's Timeline tab: how far along each of its work types is against its dates, and the whole site against its own.
 * Everyone who sees the site sees it; its owner and whoever follows the sites' progress set it up and correct it.
 * They also see what needs attention, as the bell told them. Under it, the hours logged on the site, for whoever may see them.
 */
export default function SiteTimelineTab({ project }: { project: Project }) {
    const seesHours = usePermissions().has(P.SITE_HOURS_VIEW);
    const query = useSiteProgress(project.id);
    const [settingUp, setSettingUp] = useState(false);
    const [opened, setOpened] = useState<{ id: number; correcting: boolean } | null>(null);
    const site = query.data;
    const item = site?.items.find((i) => i.id === opened?.id);
    const closed = project.status === "completed" || project.status === "archived";

    return (
        <div>
            {site?.isSetUp && <Figures site={site} closed={closed} />}
            {site?.isSetUp && closed && (
                <div className="mt"><Banner tone="done" icon="checkCircle">This site is {project.status}, so it counts as 100% done. Its work types are kept as they were left.</Banner></div>
            )}
            {site?.canManage && site.warnings.length > 0 && <SiteWarnings warnings={site.warnings} />}
            <Panel className={cx((site?.isSetUp || (site?.canManage && site.warnings.length > 0)) && "mt")} title="Progress by work type" spot="site_work_types"
                sub={site?.isSetUp ? "Each bar runs from its start to its deadline and is filled to how much is done. Click one to see how it moved." : undefined}
                tools={site?.isSetUp && site.canChange && <button className="btn btn-sm" onClick={() => setSettingUp(true)}><Icon name="edit" />Work types and dates</button>}>
                {loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the site's progress" />
                    : !site ? <SkeletonLines lines={5} />
                        : site.isSetUp ? <Timeline project={project} site={site} closed={closed} onOpen={(id) => setOpened({ id, correcting: false })} />
                            : (
                                <Empty art="projects" title="No work types on this site yet"
                                    text={site.canChange ? "Pick the work this site has and give each a deadline. Its progress then comes from them."
                                        : closed ? "It was finished without any." : `Its owner or an Execution admin picks them. Until then its progress stays at ${site.progressPct}%.`}
                                    action={site.canChange && <button className="btn btn-primary mt-s" onClick={() => setSettingUp(true)}><Icon name="plus" />Pick its work types</button>} />
                            )}
            </Panel>
            {seesHours && <SiteHours project={project} />}

            {site && settingUp && <WorkItemsModal project={project} site={site} onClose={() => setSettingUp(false)} />}
            {site && item && (opened?.correcting
                ? <CorrectWorkItemModal project={project} item={item} onClose={() => setOpened(null)} />
                : <WorkItemModal project={project} item={item} closed={closed} onClose={() => setOpened(null)}
                    onCorrect={site.canChange ? () => setOpened({ id: item.id, correcting: true }) : undefined} />)}
        </div>
    );
}

function Figures({ site, closed }: { site: SiteProgress; closed: boolean }) {
    const count = (state: Schemas["WorkItemState"]) => site.items.filter((i) => i.state === state).length;
    const late = count("late"), behind = count("behind");
    return (
        <div className="kpis">
            <Kpi label="Whole site" value={`${site.progressPct}%`} sub={<div style={{ width: 88 }}><Bar value={site.progressPct} hideValue /></div>} />
            <Kpi label="Work types done" value={`${count("done")} of ${site.items.length}`} />
            {!closed && (
                <Kpi label="Need attention" value={late + behind}
                    sub={<span className={late + behind ? "down" : "muted"}>{late + behind ? [late && `${late} late`, behind && `${behind} behind plan`].filter(Boolean).join(", ") : "all on plan"}</span>} />
            )}
            {site.deadline && (
                <Kpi label="Site's deadline" value={fmtDateY(site.deadline)}
                    sub={!closed && site.daysLeft != null && <span className={site.daysLeft < 0 ? "down" : "muted"}>{daysText(site.daysLeft)}</span>} />
            )}
        </div>
    );
}

/** The site's own progress over time, then one bar for each work type, all on the same days. */
function Timeline({ project, site, closed, onOpen }: { project: Project; site: SiteProgress; closed: boolean; onOpen: (itemId: number) => void }) {
    const history = useSiteProgressHistory(project.id);
    const ref = useRef<HTMLDivElement>(null);
    const width = useWidth(ref, 700);
    // a closed site stopped the day it was completed
    const today = closed && project.completedAt ? dayKey(project.completedAt) : companyToday();
    const span = spanOf(site, today);
    const path = overallPath(history.data?.overall ?? [], span, today);
    // the end of the deadline's day
    const deadline = site.deadline ? barOf(span, site.deadline, site.deadline) : null;

    return (
        <>
            <div className="wi-tl">
                <div className="wi-lines" aria-hidden="true">
                    {!closed && <i className="now" style={{ left: `${placeOf(span, today)}%` }} />}
                    {deadline && <i style={{ left: `${deadline.left + deadline.width}%` }} />}
                </div>
                <div className="wi-axis" ref={ref} aria-hidden="true">
                    {monthTicks(span, width).map((t) => <span key={t.day} style={{ left: `${placeOf(span, t.day)}%` }}>{t.label}</span>)}
                </div>
                <div className="wi-row wi-whole">
                    <div className="wi-name">
                        <div className="wi-title"><b>Whole site</b></div>
                        <div className="wi-sub">{site.progressPct}%{site.deadline && ` · due ${fmtDate(site.deadline)}`}</div>
                    </div>
                    <svg className="wi-line" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="The whole site's progress over time">
                        {path && <path d={path} />}
                    </svg>
                </div>
                {site.items.map((i) => {
                    const state = ITEM_STATE[i.state];
                    const bar = barOf(span, barStart(site, i), i.deadline);
                    return (
                        <button key={i.id} type="button" className="wi-row" onClick={() => onOpen(i.id)}>
                            <span className="wi-name">
                                <span className="wi-title"><b>{i.workType.name}</b>{(!closed || i.state === "done") && <Badge className={state.badge}>{state.label}</Badge>}</span>
                                <span className="wi-sub">
                                    {i.progressPct}% · due {fmtDate(i.deadline)}{!closed && i.state !== "done" && ` (${daysText(i.daysLeft)})`}
                                </span>
                            </span>
                            <span className="wi-track">
                                <span className={cx("wi-bar", !closed && state.bar, !i.startedOn && "open")} style={{ left: `${bar.left}%`, width: `${bar.width}%` }}>
                                    <i style={{ width: `${i.progressPct}%` }} />
                                </span>
                            </span>
                        </button>
                    );
                })}
            </div>
            <div className="legend mt">
                {!closed && <span><i className="k" style={{ background: "var(--now)" }} />Today: a bar filled short of it is behind its plan</span>}
                {site.deadline && <span><i className="k" style={{ background: "var(--ink-2)" }} />The site's deadline</span>}
                {site.items.some((i) => !i.startedOn) && <span><i className="wi-open-key" />No start yet: it counts from its first hours or progress</span>}
                <span>{site.equalWeights ? "Every work type counts equally." : "Each work type counts by its weight."}</span>
            </div>
            {loadFailed(history) && <div className="mt"><LoadError error={history.error} retry={() => history.refetch()} what="how the site moved" /></div>}
        </>
    );
}
