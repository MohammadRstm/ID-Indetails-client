import { useState } from "react";
import type { Domain } from "@/app/permissions/permissions";
import { AREAS } from "@/app/routing/areas";
import Waterfall, { type WaterfallStep } from "@/shared/components/Charts/Waterfall";
import { MixedCurrency, Money } from "@/shared/components/Data/Money";
import Panel from "@/shared/components/Data/Panel";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { money } from "@/shared/format/money";
import Icon from "@/shared/icons/Icon";
import type { CompanyOverview } from "../companyApi";
import { expenseParts, unconvertedExpenses } from "./companyExpenses";

/** Room for each bar's name; with less, the chart scrolls sideways instead of running the names into each other. */
const STEP_WIDTH = 88;

/** Each business's profit, each expense that takes from it, and what's left; what was nothing isn't drawn. */
function steps(t: CompanyOverview): WaterfallStep[] {
    const moved: WaterfallStep[] = [
        ...t.domains.map((d) => ({ label: AREAS[d.domain as Domain]?.label ?? d.domain, value: d.profit, kind: "gain" as const, fill: `wf-${d.domain}` })),
        ...expenseParts(t).map((p) => ({ label: p.short, value: p.value, kind: "cost" as const, fill: "wf-spend" })),
    ].filter((s) => s.value !== 0);
    return moved.length ? [...moved, { label: "Net profit", value: t.netProfit, kind: "result" }] : [];
}

/** What the expenses are made of, folded away every time the page opens. */
function Expenses({ t }: { t: CompanyOverview }) {
    const [open, setOpen] = useState(false);
    return (
        <div className="co-sheet">
            <div className="co-line">
                <button type="button" className="co-toggle" aria-expanded={open} aria-controls="co-expenses-lines"
                    aria-label={`${open ? "Hide" : "Show"} what the expenses are made of`} onClick={() => setOpen((o) => !o)}>
                    <span className="co-chev"><Icon name="chevronRight" /></span>
                    <span>Expenses</span>
                </button>
                <b className="mono"><Money value={-t.expenses} /></b>
            </div>
            <div id="co-expenses-lines" className="co-sub" hidden={!open}>
                {expenseParts(t).map((p) => (
                    <div className="co-line sub" key={p.key}><span>{p.label}</span><b className="mono"><Money value={-p.value} /></b></div>
                ))}
            </div>
        </div>
    );
}

/** How the figures are worked out, for whoever wants it. */
function HowItWorks({ days }: { days: number }) {
    return (
        <details className="co-how">
            <summary>How these figures are worked out</summary>
            <p className="hint">
                Each business earns its own profit. The company's expenses (recurring and one-off expenses, fixed salaries, paid leave and the overtime premium) belong to no project, so they come out once, here.
            </p>
            <p className="hint">
                Revenue is the money received from clients in this window, on the day it arrived; costs are the labour, expenses, site expenses and site labour dated inside it.
                Company expenses are the monthly pool of subscriptions and running costs, counted day by day for the {days} day{days === 1 ? "" : "s"} shown
                - never charged to a project or a client. One-off expenses are costs paid once, such as a refrigerator or a repair, counted in full on the day they were spent. Fixed salaries are the pay of everyone who logs no hours (admins, super admins and site staff), so no project carries it: they are counted the same way.
                Paid leave is what Design staff were paid for paid time off, which no project carries either.
                The overtime premium is what salaries paid for overtime past the month's threshold, beyond the hourly rate their projects carry those hours at.
                Advances written off are salary advances nobody paid back, counted on the day each was written off.
                Advertising is what the company's Facebook and Instagram ads spent, each day at that day's rate; no project carries it.
                AI media is what Higgsfield charged for the videos and pictures made for social posts, each job on the day it was asked for; no project carries it either.
                Everyone else's pay is already in the businesses' costs, through the hours they log.
            </p>
        </details>
    );
}

/** From each business's profit to what the company keeps, drawn: what came in, and which expenses took it. */
export default function MoneyFlow({ t, period, days }: { t: CompanyOverview | undefined; period: string; days: number }) {
    const drawn = t ? steps(t) : [];
    return (
        <Panel className="co-moves" title="Where the money went" sub={`What each business earned, then what the company's expenses took · ${period}`}>
            {!t ? <SkeletonLines lines={6} /> : (
                <>
                    {drawn.length === 0 ? <p className="muted">No profit and no expenses to show for this period.</p> : (
                        <div className="co-flow"><div style={{ minWidth: drawn.length * STEP_WIDTH }}><Waterfall steps={drawn} height={250} format={(v) => money.fmt(v)} /></div></div>
                    )}
                    <Expenses t={t} />
                    {unconvertedExpenses(t).map((amounts, i) => <div className="mt-s" key={i}><MixedCurrency amounts={amounts} /></div>)}
                </>
            )}
            <HowItWorks days={days} />
        </Panel>
    );
}
