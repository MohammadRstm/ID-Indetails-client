import { Link, useParams } from "react-router";
import { isStatus } from "@/api/errors";
import { MissingRecord } from "@/app/pages/NotFound";
import LineChart from "@/shared/components/Charts/LineChart";
import Panel, { PageHead } from "@/shared/components/Data/Panel";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { fmtDate, fmtDateY, fmtNumber, relTime } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import AdActions from "./AdActions";
import AdLeads from "./AdLeads";
import { AdWhere } from "./AdsTable";
import { AD_STATUS, fmtAdMoney, fmtCount, GOAL, resultOf, useSocialAd, type AdDay, type AdDetail, type AdGoal } from "./adsApi";

const CHAT = { messenger: "Messenger", instagram_direct: "Instagram Direct" } as const;

/** The result a goal counts on each day: reach for Seen, then messages, leads, or clicks. */
const dayResult = (goal: AdGoal, d: AdDay) => (goal === "seen" ? d.reach : goal === "messages" ? d.messages : goal === "leads" ? d.leads : d.clicks);

/** One campaign (social_ads:manage): what it spent and brought day by day, who it is shown to, and what can be done with it. */
export default function AdCampaignPage() {
    const { id } = useParams();
    const adId = Number(id);
    const valid = Number.isInteger(adId) && adId > 0;
    const query = useSocialAd(valid ? adId : null);
    if (!valid || isStatus(query.error, 404)) return <MissingRecord title="Ad not found" to="/social/ads" back="Back to ads" />;
    if (query.isError && !query.data) return <div className="page"><LoadError error={query.error} retry={() => query.refetch()} what="the ad" /></div>;
    if (!query.data) return <div className="page" aria-busy="true"><SkeletonLines lines={8} /></div>;
    return <Campaign ad={query.data} />;
}

function Campaign({ ad }: { ad: AdDetail }) {
    const c = ad.campaign;
    const status = AD_STATUS[c.status];
    const goal = GOAL[c.goal];
    const days = ad.days;
    const { has } = usePermissions();
    // a Leads ad, or one that brought leads anyway, shows who they are to whoever may see leads
    const showLeads = has(P.SOCIAL_LEADS_VIEW) && (c.goal === "leads" || c.leads > 0);
    return (
        <div className="page">
            <PageHead title={c.name}
                crumbs={<><Link to="/social/ads">Ads</Link><Icon name="chevronRight" /><span>Ad</span></>}
                sub={
                    <span className="row wrap">
                        <span className={status.badge}><Icon name={status.icon} />{status.label}</span>
                        <span>{goal.label}</span>
                        {!c.fromHourline && <span>Made in Ads Manager</span>}
                        {ad.lastReadAt && <span>Figures read {relTime(ad.lastReadAt)}</span>}
                    </span>
                }
                actions={<AdActions campaign={c} />} />

            {c.errorMessage && (
                <div className="banner attn" role="alert"><Icon name="alert" /><div><b>Meta's reason:</b> {c.errorMessage}</div></div>
            )}

            <div className="post-edit ad-layout mt">
                <div className="sa">
                    <Panel title="Day by day" sub={`What it spent and its ${goal.result.toLowerCase()} each day, as Meta reports them.`}>
                        <dl className="sa-facts" style={{ flexWrap: "wrap" }}>
                            <div><dt>Spend</dt><dd>{fmtAdMoney(c.spend, c.currency)}</dd></div>
                            <div><dt>{goal.result}</dt><dd>{fmtNumber(resultOf(c))}</dd></div>
                            <div><dt title="Each day's reach added up, so someone shown an ad on two days counts twice.">Daily reach, added up</dt><dd>{fmtNumber(c.reach)}</dd></div>
                            <div><dt>Clicks</dt><dd>{fmtNumber(c.clicks)}</dd></div>
                        </dl>
                        {days.length < 2 ? <p className="muted">{days.length === 0 ? "Nothing read for it yet." : "One day read so far: the charts start from two."}</p> : (
                            <>
                                <LineChart height={150} title="Spend by day" format={(v) => fmtAdMoney(v, c.currency)} tickEvery={Math.max(1, Math.ceil(days.length / 5))}
                                    series={[{ label: "Spend", area: true, points: days.map((d) => ({ y: d.spend, label: fmtDate(d.day), tip: `${fmtDate(d.day)} · ${fmtAdMoney(d.spend, c.currency)}` })) }]} />
                                <LineChart height={150} title={`${goal.result} by day`} tickEvery={Math.max(1, Math.ceil(days.length / 5))}
                                    series={[{ label: goal.result, points: days.map((d) => ({ y: dayResult(c.goal, d) ?? 0, label: fmtDate(d.day), tip: `${fmtDate(d.day)} · ${fmtCount(dayResult(c.goal, d))}` })) }]} />
                            </>
                        )}
                    </Panel>
                </div>
                <div className="post-side">
                    <Panel title="The ad">
                        <dl className="ad-facts">
                            <div><dt>Where</dt><dd><AdWhere row={c} /></dd></div>
                            {c.postId != null && <div><dt>Post</dt><dd><Link className="link" to={`/social/posts/${c.postId}`}>Open the post</Link></dd></div>}
                            {c.permalink && <div><dt>On the platform</dt><dd><a className="link" href={c.permalink} target="_blank" rel="noopener noreferrer">Open it <Icon name="external" /></a></dd></div>}
                            <div><dt>Budget</dt><dd>{c.dailyBudget != null ? `${fmtAdMoney(c.dailyBudget, c.currency)} a day` : c.totalBudget != null ? `${fmtAdMoney(c.totalBudget, c.currency)} in all` : "–"}</dd></div>
                            {(c.startsAt || c.endsAt) && <div><dt>Runs</dt><dd>{c.startsAt ? fmtDateY(c.startsAt) : "–"} to {c.endsAt ? fmtDateY(c.endsAt) : "no end date"}</dd></div>}
                            {ad.chat && <div><dt>Chats on</dt><dd>{CHAT[ad.chat]}</dd></div>}
                            {ad.leadFormName && <div><dt>Instant form</dt><dd>{ad.leadFormName}</dd></div>}
                            {ad.housing && <div><dt>Housing</dt><dd>Meta's housing category</dd></div>}
                        </dl>
                    </Panel>
                    <Panel title="Who sees it">
                        {!ad.audience ? <p className="muted">Its audience was set in Ads Manager.</p> : (
                            <dl className="ad-facts">
                                <div><dt>Places</dt><dd>{ad.audience.places.map((p) => (p.kind === "city" && p.radiusKm ? `${p.name} (+${p.radiusKm} km)` : p.name)).join(", ") || "–"}</dd></div>
                                <div><dt>Ages</dt><dd>{ad.audience.ageMin} to {ad.audience.ageMax}{ad.audience.ageMax >= 65 ? "+" : ""}</dd></div>
                                {ad.audience.interests.length > 0 && <div><dt>Interests</dt><dd>{ad.audience.interests.map((i) => i.name).join(", ")}</dd></div>}
                                <div><dt>Shown on</dt><dd>{[ad.audience.facebook && "Facebook", ad.audience.instagram && "Instagram"].filter(Boolean).join(" and ")}</dd></div>
                            </dl>
                        )}
                    </Panel>
                </div>
            </div>

            {showLeads && <div className="mt"><AdLeads adId={c.id} /></div>}
        </div>
    );
}
