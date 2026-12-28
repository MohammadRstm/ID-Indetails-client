import type { ReactNode } from "react";
import { MixedCurrency, Money } from "@/shared/components/Data/Money";
import Skeleton from "@/shared/components/Feedback/Skeleton";
import { plural } from "@/shared/format/labels";
import Icon from "@/shared/icons/Icon";
import type { IconName } from "@/shared/icons/icons";
import { cx } from "@/shared/utils/cx";
import type { CompanyOverview } from "../companyApi";
import { perCurrency } from "./perCurrency";

type FigureProps = { icon: IconName; tone: "in" | "out" | "billed" | "owed"; label: string; value: number | undefined; sub: ReactNode; children?: ReactNode };

function Figure({ icon, tone, label, value, sub, children }: FigureProps) {
    return (
        <div className={cx("panel co-fig", tone)}>
            <div className="co-fig-label"><Icon name={icon} />{label}</div>
            {value == null ? <Skeleton width="50%" height={24} style={{ marginTop: 6 }} /> : <div className="co-fig-value"><Money value={value} /></div>}
            {value != null && <div className="co-fig-sub">{sub}</div>}
            {children}
        </div>
    );
}

/** Both businesses together, in four figures; the money still owed stands out while there is some. */
export default function KeyFigures({ t }: { t: CompanyOverview | undefined }) {
    // amounts in a currency with no rate on their day are left out of the totals, and said here
    const costs = perCurrency((t?.domains ?? []).flatMap((d) => d.unconvertedCosts));
    return (
        <div className="co-figs" role="group" aria-label="Key figures">
            <Figure icon="trendUp" tone="in" label="Revenue" value={t?.revenue} sub={t && `${plural(t.projectsWithActivity, "project")} with activity, ${plural(t.clientsServed, "client")} served`} />
            <Figure icon="trendDown" tone="out" label="Project cost" value={t?.cost} sub="Both businesses">
                {costs.length > 0 && <div className="mt-s"><MixedCurrency amounts={costs} /></div>}
            </Figure>
            <Figure icon="file" tone="billed" label="Invoiced" value={t?.invoiced} sub={t && <><Money value={t.collected} /> collected</>}>
                {t && t.unconvertedInvoices.length > 0 && <div className="mt-s"><MixedCurrency amounts={t.unconvertedInvoices} /></div>}
            </Figure>
            <Figure icon="clock" tone={t && t.outstanding > 0 ? "owed" : "billed"} label="Outstanding today" value={t?.outstanding} sub={t && t.outstanding > 0 ? "Still owed by clients" : "Nothing owed by clients"} />
        </div>
    );
}
