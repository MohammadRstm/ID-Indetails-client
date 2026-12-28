import HelpHint from "@/domains/shared/help/HelpHint";
import { Money } from "@/shared/components/Data/Money";
import Skeleton from "@/shared/components/Feedback/Skeleton";
import { money } from "@/shared/format/money";
import { cx } from "@/shared/utils/cx";
import type { CompanyOverview } from "../companyApi";

/** How the period went, in one sentence. */
function outcome(t: CompanyOverview): string {
    if (t.netProfit > 0) return "Design and Execution earned more than the company spent.";
    if (t.netProfit === 0) return t.expenses === 0 ? "No profit and no company expenses in this period." : "Design and Execution earned exactly what the company spent.";
    if (t.grossProfit > 0) return "Design and Execution earned less than the company spent.";
    if (t.grossProfit === 0) return "Design and Execution made no profit in this period to cover the company's expenses.";
    return "Design and Execution lost money, before the company's own expenses.";
}

function coverageWords(coverage: number | null): string {
    if (coverage == null) return "No company expenses in this period";
    if (coverage >= 1) return "Profit covers all the expenses";
    if (coverage === 0) return "Profit covers none of the expenses";
    return `Profit covers ${money.pct(coverage)} of expenses`;
}

/** What the company keeps, first and largest on the page: its net profit, and how far the businesses' profit goes towards its expenses. */
export default function NetProfitBanner({ t, period }: { t: CompanyOverview | undefined; period: string }) {
    return (
        <section className="panel co-hero" aria-label="Company net profit">
            <div>
                <div className="co-hero-label">
                    Company net profit
                    <HelpHint article="company-figures" label="the company's net profit">Both businesses' profit, minus the company's expenses (recurring and one-off expenses, fixed salaries, paid leave and the overtime premium) for the period.</HelpHint>
                    <span>· {period}</span>
                </div>
                {!t ? <Skeleton width={190} height={46} style={{ marginTop: 8 }} /> : (
                    <>
                        <div className={cx("co-hero-value", t.netProfit < 0 && "loss", t.netProfit > 0 && "gain")}><Money value={t.netProfit} /></div>
                        <div className="co-hero-note">{outcome(t)}</div>
                    </>
                )}
            </div>
            {t && (
                <div className="co-cover">
                    <div className="co-cover-label">{coverageWords(t.expenseCoverage)}</div>
                    <div className="co-cover-bar" aria-hidden="true"><i style={{ width: `${Math.min(1, t.expenseCoverage ?? 0) * 100}%` }} /></div>
                    <div className="co-cover-ends">
                        <span><b><Money value={t.grossProfit} /></b> combined profit</span>
                        <span><b><Money value={t.expenses} /></b> expenses</span>
                    </div>
                </div>
            )}
        </section>
    );
}
