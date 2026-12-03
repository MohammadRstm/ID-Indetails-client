import { useState } from "react";
import { Link } from "react-router";
import { loadFailed } from "@/api/queryState";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import Panel, { PageHead } from "@/shared/components/Data/Panel";
import Empty from "@/shared/components/Feedback/Empty";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { fmtDateY } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import PermissionLetterWindow from "../letter/PermissionLetterWindow";
import CampaignWindow from "./CampaignWindow";
import { aboutOf, countsText } from "./campaignRules";
import { useCampaigns, type SocialCampaignSummary } from "./campaignsApi";

/**
 * The Plan page: the company's campaigns, newest first (any social media permission). A row opens the campaign; whoever
 * manages social media starts one.
 */
export default function CampaignsPage() {
    const query = useCampaigns();
    const [starting, setStarting] = useState(false);
    const [letter, setLetter] = useState(false);
    const canLetter = usePermissions().has(P.SOCIAL_MANAGE);
    const data = query.data;

    return (
        <div className="page">
            <PageHead title="Plan" sub="Campaigns: named runs of posts about one thing."
                actions={(
                    <>
                        {canLetter && <button type="button" className="btn" onClick={() => setLetter(true)}><Icon name="mail" />Permission letter</button>}
                        {data?.canManage && <button type="button" className="btn btn-primary" onClick={() => setStarting(true)}><Icon name="plus" />New campaign</button>}
                    </>
                )} />
            {loadFailed(query) ? <Panel><LoadError error={query.error} retry={() => query.refetch()} what="the campaigns" /></Panel>
                : !data ? <Panel><SkeletonLines lines={5} /></Panel>
                    : (
                        <Panel>
                            {data.items.length > 0 ? (
                                <ul className="post-list" aria-label="Campaigns">
                                    {data.items.map((campaign) => <CampaignRow key={campaign.id} campaign={campaign} />)}
                                </ul>
                            ) : (
                                <Empty art="projects" title="No campaigns yet"
                                    text={data.canManage ? "Start one with New campaign, then write its posts or ask Proton to plan them." : "The campaigns the social media team plans will show here."} />
                            )}
                        </Panel>
                    )}
            {starting && <CampaignWindow onClose={() => setStarting(false)} />}
            {letter && <PermissionLetterWindow onClose={() => setLetter(false)} />}
        </div>
    );
}

function CampaignRow({ campaign }: { campaign: SocialCampaignSummary }) {
    const about = aboutOf(campaign);
    return (
        <li>
            <Link className="post-row" to={`/social/campaigns/${campaign.id}`}>
                <span className="post-main">
                    <span className="post-text"><strong>{campaign.name}</strong>{about && <span className="muted"> · About {about}</span>}</span>
                    {campaign.brief && <span className="post-text muted">{campaign.brief}</span>}
                    <span className="post-marks"><span className="post-mark"><Icon name="edit" />{countsText(campaign)}</span></span>
                    <span className="post-meta muted">
                        {campaign.createdBy && <>{campaign.createdBy.name} · </>}
                        {fmtDateY(campaign.createdAt)}
                        {campaign.byProton && <> · <span className="badge">Proton</span></>}
                    </span>
                </span>
            </Link>
        </li>
    );
}
