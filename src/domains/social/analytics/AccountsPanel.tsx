import LineChart from "@/shared/components/Charts/LineChart";
import { fmtDate } from "@/shared/format/time";
import { cx } from "@/shared/utils/cx";
import { PLATFORM_NAME } from "../posts/postRules";
import { PlatformName } from "../PlatformLogo";
import type { AccountAnalytics } from "./analyticsApi";
import { fmtChange, fmtFigure } from "./figures";

/** One card for each connected account: its followers, how they moved over the span, the span's reach and views, and followers by day. */
export default function AccountsPanel({ accounts }: { accounts: AccountAnalytics[] }) {
    if (accounts.length === 0) return null;
    return (
        <section aria-label="Accounts">
            <h2 className="sa-title">Accounts</h2>
            <div className="sa-grid">
                {accounts.map((a) => <AccountCard key={a.accountId} account={a} />)}
            </div>
        </section>
    );
}

function AccountCard({ account }: { account: AccountAnalytics }) {
    const change = fmtChange(account.followersChange);
    const moved = account.followersChange ?? 0;
    return (
        <div className="panel sa-card" role="group" aria-label={`${PLATFORM_NAME[account.platform]} ${account.name}`}>
            <div className="panel-body">
                <div className="sa-card-head">
                    <strong><PlatformName platform={account.platform} size={18} /></strong>
                    <span className="muted">{account.name}</span>
                </div>
                <div className="kpi-label">Followers</div>
                <div className="row wrap" style={{ gap: 8, alignItems: "baseline" }}>
                    <span className="kpi-val">{fmtFigure(account.followers)}</span>
                    {change && <span className={cx("kpi-delta", moved >= 0 ? "up" : "down")}>{change} <span className="muted">in this period</span></span>}
                </div>
                <dl className="sa-facts">
                    <div><dt>Reach</dt><dd>{fmtFigure(account.reach)}</dd></div>
                    <div><dt>Views</dt><dd>{fmtFigure(account.views)}</dd></div>
                </dl>
                {account.series.length >= 2 && (
                    <LineChart height={110} title={`Followers of ${account.name} by day`}
                        series={[{ label: "Followers", area: true, points: account.series.map((p) => ({ y: p.followers, label: fmtDate(p.day), tip: `${fmtDate(p.day)} · ${fmtFigure(p.followers)}` })) }]}
                        tickEvery={Math.max(1, Math.ceil(account.series.length / 4))} />
                )}
            </div>
        </div>
    );
}
