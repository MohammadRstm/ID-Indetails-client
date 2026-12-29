import type { ReactNode } from "react";
import type { Domain } from "@/app/permissions/permissions";
import { AREAS } from "@/app/routing/areas";
import { CostRow, MixedCurrency, Money } from "@/shared/components/Data/Money";
import { money } from "@/shared/format/money";
import { fmtNumber } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import type { CompanyOverview } from "../companyApi";
import { perCurrency } from "./perCurrency";

type DomainFigures = CompanyOverview["domains"][number];

function Count({ label, value, sub }: { label: string; value: number; sub: ReactNode }) {
    return (
        <div>
            <div className="co-count-label">{label}</div>
            <div className="co-count-value">{fmtNumber(value)}</div>
            <div className="co-count-sub">{sub}</div>
        </div>
    );
}

/** One business in its own colour: its profit first, how much of the revenue that is, then its billing and its work. */
export default function BusinessCard({ d, period, onManage }: { d: DomainFigures; period: string; onManage?: () => void }) {
    const area = AREAS[d.domain as Domain];
    return (
        <div className={`panel co-biz co-biz-${d.domain}`}>
            <div className="panel-head">
                <Icon name={area.icon} />
                <div className="grow">
                    <div className="panel-title">{area.label}</div>
                    <div className="panel-sub">{area.tagline} · {period}</div>
                </div>
                {onManage && <div className="panel-tools"><button className="btn btn-sm" onClick={onManage}>Manage</button></div>}
            </div>
            <div className="panel-body">
                <div className="co-biz-money">
                    <div>
                        <div className="co-biz-cap">Profit{d.margin != null && <span className="co-biz-margin">{money.pct(d.margin)} margin</span>}</div>
                        <div className="co-biz-profit"><Money value={d.profit} tone={d.profit < 0 ? "down" : ""} /></div>
                        <div className="co-split" aria-hidden="true">
                            {d.margin != null && d.margin > 0 && <i className="kept" style={{ width: `${Math.min(1, d.margin) * 100}%` }} />}
                            {d.cost > 0 && <i className="spent" />}
                        </div>
                        <div className="co-split-key">
                            <span>of <Money value={d.revenue} /> revenue</span>
                            <span><i className="cost-dot" /><Money value={d.cost} /> cost</span>
                        </div>
                        {d.unconvertedCosts.length > 0 && <div className="mt-s"><MixedCurrency amounts={perCurrency(d.unconvertedCosts)} /></div>}
                    </div>
                    <div>
                        <CostRow label="Outstanding today" value={d.outstanding > 0 ? <span className="co-owed"><Money value={d.outstanding} /></span> : <Money value={d.outstanding} />} />
                        <CostRow label="Invoiced" value={<Money value={d.invoiced} />} />
                        <CostRow label="Collected" value={<Money value={d.collected} />} />
                        {d.unconvertedInvoices.length > 0 && <div className="mt-s"><MixedCurrency amounts={d.unconvertedInvoices} /></div>}
                    </div>
                </div>
                <div className="co-counts">
                    <Count label="Projects" value={d.projectsWithActivity} sub={`with activity · ${d.activeProjects} active now`} />
                    <Count label="People" value={d.people} sub={d.tracksHours ? `${d.loggers} logged work` : "hours not tracked"} />
                    <Count label="Clients" value={d.clientsServed} sub={`served · ${d.allClients} in total`} />
                </div>
            </div>
        </div>
    );
}
