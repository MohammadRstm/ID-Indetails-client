import LineChart from "@/shared/components/Charts/LineChart";
import Panel from "@/shared/components/Data/Panel";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { fmtDate, relTime } from "@/shared/format/time";
import { fmtFigure } from "../analytics/figures";
import { useSocialPostAnalytics, type TargetAnalytics } from "../analytics/analyticsApi";
import { Where } from "../PlatformLogo";
import { whereOf } from "./postRules";

const FIGURES = [
    ["reach", "Reach"], ["views", "Views"], ["likes", "Likes"], ["comments", "Comments"], ["shares", "Shares"], ["saves", "Saves"], ["interactions", "Interactions"],
] as const;

/**
 * How a post that went out did, for each place it went (social_analytics:view): the platform's latest figures, a dash
 * for one it didn't give, and a small chart of interactions by day once a place has been read on more than one day.
 */
export default function PostFigures({ postId }: { postId: number }) {
    const query = useSocialPostAnalytics(postId, true);
    const data = query.data;
    return (
        <Panel title="Figures" sub={data?.lastReadAt ? `Read ${relTime(data.lastReadAt)}, from Facebook and Instagram.` : "From Facebook and Instagram, read once a day."}>
            {query.isError && !data ? <LoadError error={query.error} retry={() => query.refetch()} what="the figures" />
                : !data ? <SkeletonLines lines={3} />
                    : data.targets.length === 0 ? <p className="muted">Nothing of this post went out.</p>
                        : (
                            <ul className="post-targets" aria-label="Figures">
                                {data.targets.map((t) => <Target key={t.targetId} target={t} />)}
                            </ul>
                        )}
        </Panel>
    );
}

function Target({ target }: { target: TargetAnalytics }) {
    const where = whereOf(target.platform, target.placement);
    const latest = target.latest;
    return (
        <li className="post-target" role="group" aria-label={`Figures of the ${where}`}>
            <strong><Where platform={target.platform} placement={target.placement} /></strong>
            {latest ? (
                <dl className="sa-facts" style={{ flexWrap: "wrap" }}>
                    {FIGURES.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{fmtFigure(latest[key])}</dd></div>)}
                </dl>
            ) : <p className="muted">Not read yet</p>}
            {target.history.length >= 2 && (
                <LineChart height={110} title={`Interactions of the ${where} by day`}
                    series={[{ label: "Interactions", area: true, points: target.history.map((h) => ({ y: h.figures.interactions, label: fmtDate(h.day), tip: `${fmtDate(h.day)} · ${fmtFigure(h.figures.interactions)}` })) }]}
                    tickEvery={Math.max(1, Math.ceil(target.history.length / 4))} />
            )}
        </li>
    );
}
