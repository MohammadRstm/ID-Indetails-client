import { useMemo, useState } from "react";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { Banner } from "@/shared/components/Data/Bits";
import Panel, { PageHead } from "@/shared/components/Data/Panel";
import Empty from "@/shared/components/Feedback/Empty";
import { ContactLink, ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import { fmtDateY, relTime } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { loadFailed } from "@/api/queryState";
import MetricChecksPanel from "./analytics/MetricChecksPanel";
import TaggedLinksWindow from "./links/TaggedLinksWindow";
import { PlatformLogo } from "./PlatformLogo";
import { useCheckSocialConnection, useSocialConnection, type SocialAccount, type SocialConnection } from "./socialApi";

const PLATFORM: Record<SocialAccount["platform"], string> = { facebook: "Facebook Page", instagram: "Instagram" };
const STATUS: Record<SocialAccount["status"], { label: string; badge: string }> = {
    ok: { label: "Connected", badge: "badge badge-active" },
    needs_attention: { label: "Needs attention", badge: "badge badge-hold" },
    disconnected: { label: "Disconnected", badge: "badge" },
};

/**
 * The company's Facebook Page and Instagram account as Meta last reported them
 * (any social media permission), with a button to ask Meta again for whoever holds social:publish.
 */
export default function SocialAccountsPage() {
    const query = useSocialConnection();
    const connection = query.data;
    const [linking, setLinking] = useState(false);
    return (
        <div className="page">
            <PageHead title="Accounts" sub="The Facebook Page and Instagram account the company posts to."
                actions={<button type="button" className="btn" onClick={() => setLinking(true)}><Icon name="external" />Link for the bio</button>} />
            {linking && <TaggedLinksWindow campaignId={null} onClose={() => setLinking(false)} />}
            {loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the connection" />
                : !connection ? <div className="panel"><div className="panel-body"><SkeletonLines lines={5} /></div></div>
                    : !connection.configured ? <NotConnected />
                        : <Connected connection={connection} />}
        </div>
    );
}

/** Meta isn't set up on the server yet: there is nothing for anyone here to do but ask the developer. */
function NotConnected() {
    return (
        <div className="panel">
            <Empty art="done" title="Social media isn't connected yet"
                text={<>The company's Meta app, access token and Facebook Page are set on the server by the developer. Once they are, the accounts show here. <ContactLink about={() => ({ ref: null, at: new Date().toISOString(), message: "Social media isn't connected yet" })} /></>} />
        </div>
    );
}

function Connected({ connection }: { connection: SocialConnection }) {
    const canPublish = usePermissions().has(P.SOCIAL_PUBLISH);
    const check = useCheckSocialConnection();
    // accounts that no longer work go last
    const accounts = useMemo(() => [...connection.accounts].sort((a, b) => Number(a.status === "disconnected") - Number(b.status === "disconnected")), [connection.accounts]);
    const neverChecked = connection.accounts.length === 0 && connection.checkedAt == null;

    return (
        <>
            {connection.problems.length > 0 && (
                <div className="stack" style={{ display: "grid", gap: 8, marginBottom: 12 }}>
                    {connection.problems.map((problem) => <Banner key={problem} tone="hold" icon="alert">{problem}</Banner>)}
                </div>
            )}
            <Panel title="Connected accounts" flush={accounts.length > 0} tools={canPublish && (
                <button className="btn btn-sm" disabled={check.isPending}
                    onClick={() => check.mutate(undefined, { onSuccess: () => toast({ text: "Connection checked", icon: "checkCircle" }) })}>
                    <Icon name="refresh" />{check.isPending ? "Checking…" : "Check connection"}
                </button>
            )}>
                {check.error != null && (
                    <div className="err" role="alert" style={{ margin: accounts.length > 0 ? "10px 14px" : "0 0 10px" }}>
                        <Icon name="alert" /><span><ErrorMessage error={check.error} /></span>
                    </div>
                )}
                {neverChecked ? (
                    <Empty art="time" title="The connection hasn't been checked yet"
                        text={canPublish ? "Press Check connection to ask Meta which accounts are connected." : "Someone who can publish needs to check it first."} />
                ) : accounts.length === 0 ? (
                    <Empty art="search" title="No accounts came back" text="Meta answered, but no Facebook Page or Instagram account is connected." />
                ) : (
                    <div className="tbl-wrap">
                        <table className="tbl tbl-min">
                            <thead><tr><th>Account</th><th>Status</th><th>Checked</th></tr></thead>
                            <tbody>{accounts.map((a) => <AccountRow key={a.id} account={a} />)}</tbody>
                        </table>
                    </div>
                )}
            </Panel>
            <Facts connection={connection} />
            <MetricChecksPanel />
        </>
    );
}

function AccountRow({ account: a }: { account: SocialAccount }) {
    const status = STATUS[a.status];
    return (
        <tr className={cx(a.status === "disconnected" && "social-off")}>
            <td>
                <div style={{ fontWeight: 600 }}>{a.name}</div>
                {/* Instagram is already named by its handle */}
                <div className="muted" style={{ fontSize: 11.5 }}><PlatformLogo platform={a.platform} size={14} /> {PLATFORM[a.platform]}{a.username && a.name !== `@${a.username}` && <> · @{a.username}</>}</div>
            </td>
            <td>
                <span className={status.badge}>{status.label}</span>
                {a.statusNote && <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>{a.statusNote}</div>}
            </td>
            <td className="muted">{relTime(a.lastCheckedAt)}</td>
        </tr>
    );
}

/** Instagram's allowance and when the access token ends: shown only when the API says them. */
function Facts({ connection }: { connection: SocialConnection }) {
    const { instagramQuota: quota, tokenExpiresAt } = connection;
    if (!quota && !tokenExpiresAt) return null;
    return (
        <div className="panel mt">
            <div className="panel-body">
                {quota && <p>{quota.used} of {quota.total} posts used in the last 24 hours</p>}
                {tokenExpiresAt && <p className={quota ? "mt-s" : undefined}>The access token ends on {fmtDateY(tokenExpiresAt)}</p>}
            </div>
        </div>
    );
}
