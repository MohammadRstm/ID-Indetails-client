import { useNavigate } from "react-router";
import type { Domain } from "@/app/permissions/permissions";
import Figure from "@/shared/components/Charts/Figure";
import SpreadChart from "@/shared/components/Charts/SpreadChart";
import { Kpi } from "@/shared/components/Data/Kpi";
import Empty from "@/shared/components/Feedback/Empty";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { money } from "@/shared/format/money";
import { fmtDateY } from "@/shared/format/time";
import type { ProjectTotals } from "./projectsApi";

/** "Project prices" on an overview: the average, how far prices usually sit from it, and every project around it. */
export default function ProjectPricesCard({ totals, domain }: { totals: ProjectTotals | undefined; domain: Domain }) {
    const navigate = useNavigate();
    const p = totals?.prices;
    const usual = p?.usualFrom != null && p.usualTo != null ? { from: p.usualFrom, to: p.usualTo } : null;
    return (
        <Figure title="Project prices" sub={totals ? `${p!.projects.length} of ${totals.clientProjects} client projects have a price. Before TVA, archived left out.` : "What clients agreed to pay, before TVA."}
            table={p && p.projects.length > 0 ? {
                cols: [{ label: "Project" }, { label: "Started" }, { label: "Price", right: true, mono: true }],
                rows: p.projects.map((x) => [x.title, fmtDateY(x.startDate), money.exact(x.price)]),
            } : undefined}>
            {!p ? <SkeletonLines lines={6} /> : p.average == null ? (
                <Empty title="No prices yet" text="The average shows once a project has a price." />
            ) : (
                <>
                    <div className="kpis kpis-row" style={{ marginBottom: 12 }}>
                        <Kpi label="Average price" value={money.exact(p.average)} />
                        <Kpi label="Standard deviation" value={p.deviation == null ? "-" : `± ${money.exact(p.deviation)}`}
                            sub={p.deviation == null ? <span>needs two prices or more</span> : <span>how far prices usually sit from the average</span>} />
                        {usual && <Kpi label="Usual range" value={rangeWords(usual)} />}
                    </div>
                    <SpreadChart title="Each project's price around the average" points={p.projects.map((x) => ({ id: x.projectId, label: x.title, sub: fmtDateY(x.startDate), value: x.price }))}
                        average={p.average} usual={usual} format={(v) => money.fmt(v)} formatPoint={(v) => money.exact(v)} onOpen={(id) => navigate(`/${domain}/projects/${id}`)} />
                    <div className="legend">
                        <span><i className="k" style={{ width: 9, height: 9, borderRadius: "50%", background: "var(--chart)" }} />A project, oldest first</span>
                        <span><i className="k sp-key-avg" />Average</span>
                        {usual && <span><i className="k sp-key-band" />Usual range</span>}
                    </div>
                </>
            )}
        </Figure>
    );
}

const rangeWords = (r: { from: number; to: number }) => `${money.fmt(r.from)} to ${money.fmt(r.to)}`;
