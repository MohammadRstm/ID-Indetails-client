import { Link } from "react-router";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import Panel from "@/shared/components/Data/Panel";
import { PlatformName } from "../PlatformLogo";
import type { Finding } from "./analyticsApi";
import { CONFIDENCE, FINDING_KIND, posts } from "./figures";

/** Where a finding sends its reader. Boosting is for those who run the ads; anyone else is shown the post. */
function linkOf(finding: Finding, canBoost: boolean): { to: string; label: string } {
    switch (finding.action) {
        case "open_content": return { to: "/social/analytics/content", label: "Open Content" };
        case "open_publishing": return { to: "/social/analytics/publishing", label: "Open Publishing" };
        case "plan_posts": return { to: "/social/calendar", label: "Open the Calendar" };
        case "boost_post": return { to: `/social/posts/${finding.postId}`, label: canBoost ? "Open the post to boost it" : "Open the post" };
        default: return { to: `/social/posts/${finding.postId}`, label: "Open the post" };
    }
}

/**
 * What the API's rules found worth acting on: each finding in the server's own words, with the figures and the posts
 * it stands on. The page writes none of it and ranks none of it.
 */
export default function FindingsPanel({ findings }: { findings: Finding[] }) {
    const canBoost = usePermissions().has(P.SOCIAL_ADS_MANAGE);
    return (
        <Panel title="Findings" sub="Worked out by fixed rules from the figures on these tabs. They say what happened, never why.">
            {findings.length === 0 ? (
                <p className="muted">Nothing stands out yet. A finding needs figures from this period and the one before, or enough posts to compare.</p>
            ) : (
                <ul className="sa-findings" aria-label="Findings">
                    {findings.map((f) => {
                        const link = linkOf(f, canBoost);
                        return (
                            <li key={`${f.code}-${f.platform}-${f.targetId ?? ""}`} className="sa-finding">
                                <div className="sa-finding-head">
                                    <span className="badge">{FINDING_KIND[f.kind]}</span>
                                    <PlatformName platform={f.platform} size={13} />
                                    {f.confidence && f.sample != null && <span title={CONFIDENCE[f.confidence].hint}>{posts(f.sample)} · {CONFIDENCE[f.confidence].label}</span>}
                                </div>
                                <h3>{f.what}</h3>
                                <p className="muted">{f.why}</p>
                                <p>{f.do}</p>
                                <dl>
                                    {f.figures.map((x) => <div key={x.label} style={{ display: "contents" }}><dt>{x.label}</dt><dd>{x.value}</dd></div>)}
                                </dl>
                                <Link className="btn btn-sm" to={link.to}>{link.label}</Link>
                            </li>
                        );
                    })}
                </ul>
            )}
        </Panel>
    );
}
