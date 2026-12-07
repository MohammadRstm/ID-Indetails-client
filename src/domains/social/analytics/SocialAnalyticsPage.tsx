import { useState } from "react";
import { Link } from "react-router";
import { loadFailed } from "@/api/queryState";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { Banner } from "@/shared/components/Data/Bits";
import Panel, { PageHead } from "@/shared/components/Data/Panel";
import Empty from "@/shared/components/Feedback/Empty";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import Skeleton from "@/shared/components/Feedback/Skeleton";
import DateInput from "@/shared/components/Forms/DateInput";
import { Segmented } from "@/shared/components/Forms/Filters";
import { companyToday, relTime } from "@/shared/format/time";
import { customRange, FIRST_DAY, rangeLabel } from "@/domains/website/analytics/analyticsRange";
import { useLinksExpire } from "../useLinksExpire";
import AccountsPanel from "./AccountsPanel";
import { useSocialAnalytics } from "./analyticsApi";
import { PRESETS, presetRange, type RangeKey } from "./figures";
import PlatformTotals from "./PlatformTotals";
import PostsTable from "./PostsTable";
import RefreshButton from "./RefreshButton";
import TopPosts from "./TopPosts";

/**
 * The Social media area's Analytics page (social_analytics:view): how the company's accounts and posts do on Facebook
 * and Instagram, from the figures Hourline reads once a day. Every number is the platform's, as the API adds it up.
 */
export default function SocialAnalyticsPage() {
    const today = companyToday();
    const [rangeKey, setRangeKey] = useState<RangeKey>("30d");
    const [custom, setCustom] = useState(() => presetRange(30, today));
    const preset = PRESETS.find((p) => p.value === rangeKey);
    const range = preset ? presetRange(preset.days, today) : custom;

    const query = useSocialAnalytics(range);
    const data = query.data;
    const imageFailed = useLinksExpire(data?.linksExpireAt, query.refetch);
    const neverRead = data?.configured === true && data.lastReadAt == null;

    const chooseRange = (key: RangeKey) => {
        // a custom period starts from the one being looked at
        if (key === "custom") setCustom(range);
        setRangeKey(key);
    };

    const actions = (
        <>
            <Segmented value={rangeKey} onChange={chooseRange} aria-label="Period"
                options={[...PRESETS.map(({ value, label }) => ({ value, label })), { value: "custom" as const, label: "Custom" }]} />
            {rangeKey === "custom" && (
                <div className="row" style={{ gap: 6 }}>
                    <div style={{ width: 142 }}>
                        <DateInput value={custom.from} min={FIRST_DAY} max={today} aria-label="From"
                            onChange={(day) => day && setCustom(customRange(custom, "from", day, today))} />
                    </div>
                    <span className="muted">to</span>
                    <div style={{ width: 142 }}>
                        <DateInput value={custom.to} min={FIRST_DAY} max={today} aria-label="To"
                            onChange={(day) => day && setCustom(customRange(custom, "to", day, today))} />
                    </div>
                </div>
            )}
            {data?.configured && !neverRead && <RefreshButton />}
        </>
    );

    return (
        <div className="page">
            <PageHead title="Analytics" actions={actions}
                sub="How the company's posts and accounts do. The figures are Facebook's and Instagram's own, read once a day." />

            {data?.configured && data.lastReadAt && (
                <div className="muted analytics-status" aria-live="polite">
                    {rangeLabel(range)} · Figures read {relTime(data.lastReadAt)}
                    {query.isFetching && " · refreshing"}
                </div>
            )}

            {loadFailed(query) ? <Panel><LoadError error={query.error} retry={() => query.refetch()} what="the figures" /></Panel>
                : !data ? <Loading />
                    : !data.configured ? <NotConnected />
                        : neverRead ? (
                            <Panel>
                                <Empty art="time" title="No figures have been read yet"
                                    text="Hourline reads the platforms' figures once a day. Press Refresh to read them now."
                                    action={<RefreshButton />} />
                            </Panel>
                        ) : (
                            <div className="sa" style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }}>
                                {query.isError && (
                                    <Banner tone="attn" icon="alert" action={<button type="button" className="btn btn-sm" onClick={() => query.refetch()}>Try again</button>}>
                                        <ErrorMessage error={query.error} />
                                    </Banner>
                                )}
                                <AccountsPanel accounts={data.accounts} />
                                <PlatformTotals totals={data.totals} />
                                <TopPosts rows={data.top} onImageFailed={imageFailed} />
                                <PostsTable key={`${data.from}-${data.to}`} rows={data.posts} />
                            </div>
                        )}
        </div>
    );
}

/** Meta isn't set up on the server yet, so there is nothing to read. Whoever may open Accounts is pointed there. */
function NotConnected() {
    const canOpenAccounts = usePermissions().hasAny(P.SOCIAL_VIEW, P.SOCIAL_MANAGE, P.SOCIAL_PUBLISH);
    return (
        <Panel>
            <Empty art="done" title="Facebook and Instagram aren't connected yet"
                text="Once the connection is set up on the server, the figures of the company's posts and accounts show here."
                action={canOpenAccounts ? <Link className="btn" to="/social/accounts">Open Accounts</Link> : undefined} />
        </Panel>
    );
}

function Loading() {
    return (
        <div className="sa" aria-busy="true" aria-label="Loading">
            <Panel><Skeleton height={120} /></Panel>
            <Panel><Skeleton height={90} /></Panel>
        </div>
    );
}
