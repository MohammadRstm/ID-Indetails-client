import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { errorMessage } from "@/api/errors";
import { downloadFile, fetchBlob, printFile } from "@/api/download";
import { loadFailed } from "@/api/queryState";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import { money } from "@/shared/format/money";
import { companyToday, MONTHS_LONG, partsOf } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { useCompanyYear } from "../companyApi";

/** The first year a report can be made for (MonthlyReportService.MinYear). */
const FIRST_YEAR = 2000;
const REPORT = "/company/reports/monthly";

/** "2026-11" for a month key's report: the first day of the month, as the API asks for it. */
const firstDay = (month: string) => `${month}-01`;
const nameOf = (month: string) => `${MONTHS_LONG[partsOf(firstDay(month)).month]} ${partsOf(firstDay(month)).year}`;

/** The selected month's PDF, as an address the page can show; let go when the month changes. */
function useReportPdf(month: string) {
    const query = useQuery({
        queryKey: ["company", "reports", "monthly", month],
        queryFn: async () => (await fetchBlob(REPORT, { month: firstDay(month) })).blob,
        staleTime: 5 * 60_000,
    });
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        if (!query.data) return;
        const address = URL.createObjectURL(query.data);
        setUrl(address);
        return () => URL.revokeObjectURL(address);
    }, [query.data]);
    return { ...query, url: query.data ? url : null };
}

/**
 * The company's reports (company:view and financial:view, the super admins'): each month of a year with its revenue and
 * net profit, and the chosen month's report as the PDF it prints as, to print or download. The report is black and
 * white, made for printing. This month's runs to today.
 */
export default function CompanyReportsPage() {
    const today = companyToday();
    const thisMonth = today.slice(0, 7);
    const thisYear = partsOf(today).year;
    const [params, setParams] = useSearchParams();
    const asked = Number(params.get("year"));
    const year = Number.isInteger(asked) && asked >= FIRST_YEAR && asked <= thisYear ? asked : thisYear;
    const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`).filter((m) => m <= thisMonth).reverse();
    const lastClosed = months.find((m) => m < thisMonth) ?? months[0];
    const askedMonth = params.get("month");
    const month = askedMonth && months.includes(askedMonth) ? askedMonth : lastClosed;
    const figures = useCompanyYear(year);
    const byMonth = new Map((figures.data ?? []).map((m) => [m.month.slice(0, 7), m]));
    const pdf = useReportPdf(month);
    const [busy, setBusy] = useState<"print" | "download" | null>(null);

    const go = (next: Record<string, string | null>) => setParams((current) => {
        const out = new URLSearchParams(current);
        for (const [k, v] of Object.entries(next)) {
            if (v == null) out.delete(k); else out.set(k, v);
        }
        return out;
    });

    async function act(kind: "print" | "download") {
        setBusy(kind);
        const name = `monthly-report-${month}.pdf`;
        try {
            if (kind === "print") await printFile(REPORT, { month: firstDay(month) }, name);
            else await downloadFile(REPORT, name, { month: firstDay(month) });
        } catch (e) {
            toast({ text: kind === "print" ? "The report wasn't printed" : "The report wasn't downloaded", sub: errorMessage(e), icon: "alert" });
        } finally {
            setBusy(null);
        }
    }

    return (
        <div className="page">
            <div className="page-head">
                <div>
                    <h1 className="page-title">Reports</h1>
                    <div className="page-sub">The company's monthly report, in black and white for printing</div>
                </div>
                <div className="page-actions">
                    {year !== thisYear && <button className="btn" onClick={() => go({ year: null, month: null })}>This year</button>}
                    <button className="btn btn-quiet" aria-label="Previous year" disabled={year <= FIRST_YEAR} onClick={() => go({ year: String(year - 1), month: null })}><Icon name="chevronLeft" /></button>
                    <b className="rp-year" aria-live="polite">{year}</b>
                    <button className="btn btn-quiet" aria-label="Next year" disabled={year >= thisYear} onClick={() => go({ year: String(year + 1), month: null })}><Icon name="chevronRight" /></button>
                </div>
            </div>

            <div className="rp-layout">
                <div className="panel rp-months">
                    <div className="panel-head"><div className="panel-title">Monthly reports</div></div>
                    {loadFailed(figures) ? <div className="panel-body"><LoadError error={figures.error} retry={() => figures.refetch()} what="the months" /></div> : (
                        <ul className="rp-list" aria-label="Months">
                            {months.map((m) => {
                                const f = byMonth.get(m);
                                return (
                                    <li key={m}>
                                        <button type="button" className={cx("rp-month", m === month && "on")} aria-current={m === month ? "true" : undefined}
                                            onClick={() => go({ month: m })}>
                                            <span className="rp-name">{MONTHS_LONG[partsOf(firstDay(m)).month]}{m === thisMonth && <em> · in progress</em>}</span>
                                            <span className="rp-fig">{f ? <>{money.fmt(f.revenue)} <i>revenue</i></> : figures.isPending ? "…" : "-"}</span>
                                            <span className="rp-fig">{f ? <>{money.fmt(f.netProfit)} <i>net</i></> : ""}</span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>

                <div className="panel rp-preview">
                    <div className="panel-head">
                        <div>
                            <div className="panel-title">{nameOf(month)}</div>
                            <div className="panel-sub">{month === thisMonth ? "In progress: the figures run to today." : "Monthly report"}</div>
                        </div>
                        <div className="row" style={{ gap: 6 }}>
                            <button className="btn" disabled={busy != null} onClick={() => void act("download")}><Icon name="download" />{busy === "download" ? "Downloading…" : "Download"}</button>
                            <button className="btn btn-primary" disabled={busy != null} onClick={() => void act("print")}><Icon name="print" />{busy === "print" ? "Preparing…" : "Print"}</button>
                        </div>
                    </div>
                    <div className="rp-frame">
                        {loadFailed(pdf) ? <div className="panel-body"><LoadError error={pdf.error} retry={() => pdf.refetch()} what="the report" /></div>
                            : pdf.url ? <iframe title={`Monthly report, ${nameOf(month)}`} src={pdf.url} />
                                : <div className="panel-body"><SkeletonLines lines={10} /><p className="muted rp-wait">Making the report…</p></div>}
                    </div>
                </div>
            </div>
        </div>
    );
}
