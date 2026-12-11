import { useMemo } from "react";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import Panel from "@/shared/components/Data/Panel";
import Empty from "@/shared/components/Feedback/Empty";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import { relTime } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { loadFailed } from "@/api/queryState";
import { PlatformLogo } from "../PlatformLogo";
import { useRunSocialMetricChecks, useSocialMetricChecks, type MetricCheck } from "./analyticsApi";

const LEVEL: Record<MetricCheck["level"], string> = {
    instagram_account: "Instagram account",
    instagram_post: "Instagram posts",
    instagram_reel: "Instagram reels",
    instagram_story: "Instagram stories",
    facebook_page: "Facebook Page",
    facebook_post: "Facebook posts",
    facebook_reel: "Facebook reels",
    facebook_story: "Facebook stories",
};

const STATUS: Record<Exclude<MetricCheck["status"], "answers">, { label: string; badge: string }> = {
    empty: { label: "Nothing yet", badge: "badge" },
    refused: { label: "Refused", badge: "badge badge-hold" },
    not_asked: { label: "Not asked", badge: "badge" },
};

interface Level { level: MetricCheck["level"]; platform: MetricCheck["platform"]; given: number; rest: MetricCheck[] }

/** The API lists a level's figures together, so the levels come out in its order. */
function byLevel(metrics: MetricCheck[]): Level[] {
    const levels = new Map<MetricCheck["level"], Level>();
    for (const m of metrics) {
        const level = levels.get(m.level) ?? { level: m.level, platform: m.platform, given: 0, rest: [] };
        if (m.status === "answers") level.given += 1;
        else level.rest.push(m);
        levels.set(m.level, level);
    }
    return [...levels.values()];
}

/**
 * Which figures Facebook and Instagram give the company's accounts, as of the last time they were asked
 * (social_analytics:view), with a button to ask again for whoever also holds social:publish.
 */
export default function MetricChecksPanel() {
    const { has } = usePermissions();
    const canSee = has(P.SOCIAL_ANALYTICS_VIEW);
    const canCheck = has(P.SOCIAL_PUBLISH);
    const query = useSocialMetricChecks(canSee);
    const run = useRunSocialMetricChecks();
    const checks = query.data;
    const levels = useMemo(() => byLevel(checks?.metrics ?? []), [checks?.metrics]);
    if (!canSee || checks?.configured === false) return null;

    return (
        <Panel className="mt" title="What the platforms give" flush={levels.length > 0}
            sub={checks?.checkedAt ? `Asked ${relTime(checks.checkedAt)}` : undefined}
            tools={canCheck && checks != null && (
                <button className="btn btn-sm" disabled={run.isPending}
                    onClick={() => run.mutate(undefined, { onSuccess: () => toast({ text: "Figures checked", icon: "checkCircle" }) })}>
                    <Icon name="refresh" />{run.isPending ? "Asking…" : "Check figures"}
                </button>
            )}>
            {run.error != null && (
                <div className="err" role="alert" style={{ margin: levels.length > 0 ? "10px 14px" : "0 0 10px" }}>
                    <Icon name="alert" /><span><ErrorMessage error={run.error} /></span>
                </div>
            )}
            {loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="what the platforms give" />
                : !checks ? <SkeletonLines lines={4} />
                    : levels.length === 0 ? (
                        <Empty art="time" title="The platforms haven't been asked yet"
                            text={canCheck
                                ? "Press Check figures to ask Facebook and Instagram which figures they give these accounts. It only reads."
                                : "Someone who can publish needs to check first."} />
                    ) : (
                        <div className="tbl-wrap">
                            <table className="tbl tbl-min" aria-label="What the platforms give">
                                <thead><tr><th>Figures of</th><th>Given</th><th>Not given</th></tr></thead>
                                <tbody>{levels.map((l) => <LevelRow key={l.level} level={l} />)}</tbody>
                            </table>
                        </div>
                    )}
        </Panel>
    );
}

function LevelRow({ level: l }: { level: Level }) {
    const notAsked = l.given === 0 && l.rest.every((m) => m.status === "not_asked");
    return (
        <tr>
            <td style={{ fontWeight: 600, whiteSpace: "nowrap" }}><PlatformLogo platform={l.platform} size={14} /> {LEVEL[l.level]}</td>
            <td className="muted" style={{ whiteSpace: "nowrap" }}>{notAsked ? "—" : `${l.given} of ${l.given + l.rest.length}`}</td>
            <td>
                {notAsked ? <span className="muted">{l.rest[0]?.note ?? "Not asked."}</span>
                    : l.rest.length === 0 ? <span className="muted">Everything asked for</span>
                        : (
                            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
                                {l.rest.map((m) => (
                                    <li key={m.metric}>
                                        <code>{m.metric}</code> <span className={STATUS[m.status as keyof typeof STATUS].badge}>{STATUS[m.status as keyof typeof STATUS].label}</span>
                                        {m.note && <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{m.note}</div>}
                                    </li>
                                ))}
                            </ul>
                        )}
            </td>
        </tr>
    );
}
