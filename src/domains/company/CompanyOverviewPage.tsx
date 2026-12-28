import { useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { P } from "@/app/permissions/codes";
import type { Domain } from "@/app/permissions/permissions";
import { usePermissions } from "@/app/permissions/usePermissions";
import { AREAS } from "@/app/routing/areas";
import { domainHome } from "@/app/routing/home";
import Board, { BoardButton } from "@/shared/components/Board/Board";
import Tabs from "@/shared/components/Data/Tabs";
import LoadError from "@/shared/components/Feedback/LoadError";
import { companyToday, daysBetween } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import TeamsSettings from "../shared/settings/TeamsSettings";
import { useCompanyOverview } from "./companyApi";
import { companyPeriod, lastChoice, rememberChoice, type PeriodChoice } from "./companyPeriod";
import PeriodBar from "./PeriodBar";
import CompanyForecast from "./forecast/CompanyForecast";
import BusinessCard from "./overview/BusinessCard";
import KeyFigures from "./overview/KeyFigures";
import MoneyFlow from "./overview/MoneyFlow";
import NetProfitBanner from "./overview/NetProfitBanner";
import CompanyPipeline from "./pipeline/CompanyPipeline";
import CompanyPeople from "./people/CompanyPeople";
import { MeetingsBoard } from "../shared/meetings/Meetings";
import { loadFailed } from "@/api/queryState";
import type { IconName } from "@/shared/icons/icons";

type Tab = "overview" | "forecast" | "pipeline" | "people" | "teams" | "meetings";

const SUBS: Record<Exclude<Tab, "overview">, string> = {
    forecast: "The company's cash this month and the months ahead, in three cases",
    pipeline: "The work coming in: leads, prices sent, agreed work to invoice and money owed",
    people: "Everyone in Design, Execution and above them",
    teams: "The departments of both businesses",
    meetings: "General meetings, and the meetings of both businesses' projects",
};

/**
 * Both businesses and what the company keeps, over one window (the prototype's P.CompanyOverview). Each
 * business earns its own profit; the company's expenses belong to neither, so they come out once, here.
 * Its People and Teams tabs are the API's: the prototype had a fixed staff and fixed teams.
 */
export default function CompanyOverviewPage() {
    const permissions = usePermissions();
    const [params, setParams] = useSearchParams();
    const tabs: { key: Tab; label: string; icon: IconName }[] = [
        { key: "overview", label: "Overview", icon: "overview" },
        // the cash ahead reads the money, so only those who see it get the tab
        ...(permissions.has(P.FINANCIAL_VIEW) ? [{ key: "forecast" as const, label: "Forecast", icon: "trendUp" as const }] : []),
        ...(permissions.has(P.FINANCIAL_VIEW) ? [{ key: "pipeline" as const, label: "Pipeline", icon: "filter" as const }] : []),
        ...(permissions.has(P.EMPLOYEE_VIEW) ? [{ key: "people" as const, label: "People", icon: "people" as const }] : []),
        { key: "teams", label: "Departments", icon: "building" },
        ...(permissions.has(P.MEETING_MANAGE) ? [{ key: "meetings" as const, label: "Meetings", icon: "calendar" as const }] : []),
    ];
    const requested = params.get("tab");
    const tab = tabs.find((t) => t.key === requested)?.key ?? "overview";
    const open = (next: Tab) => {
        if (next === "overview") params.delete("tab");
        else params.set("tab", next);
        setParams(params, { replace: true });
    };

    return (
        <div className="page">
            {tab === "overview" ? <Figures tabs={<Tabs value={tab} onChange={open} items={tabs} />} /> : (
                <>
                    <div className="page-head">
                        <div>
                            <h1 className="page-title">Company overview</h1>
                            <div className="page-sub">{SUBS[tab]}</div>
                        </div>
                    </div>
                    <Tabs value={tab} onChange={open} items={tabs} />
                    {tab === "forecast" ? <CompanyForecast /> : tab === "pipeline" ? <CompanyPipeline /> : tab === "people" ? <CompanyPeople /> : tab === "meetings" ? <MeetingsBoard domain={null} newButton /> : (
                        <div className="grid g-2">
                            <TeamsSettings domain="design" named />
                            <TeamsSettings domain="execution" named />
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

/** The overview tab: the period, the company's net profit first, then its key figures, where the money went and each business. */
function Figures({ tabs }: { tabs: ReactNode }) {
    const navigate = useNavigate();
    const permissions = usePermissions();
    const [choice, setChoice] = useState<PeriodChoice>(lastChoice);
    const [editing, setEditing] = useState(false);
    const today = companyToday();
    const period = companyPeriod(choice, today);
    const overview = useCompanyOverview({ from: period.from, to: period.to });
    const t = overview.data;
    const days = Math.max(1, daysBetween(period.from, period.to) + 1);
    const choose = (next: PeriodChoice) => { rememberChoice(next); setChoice(next); };
    const label = (d: string) => AREAS[d as Domain]?.label ?? d;

    return (
        <>
            <div className="page-head">
                <div>
                    <h1 className="page-title">Company overview</h1>
                    <div className="page-sub">Design and Execution together · {period.label}</div>
                </div>
                <div className="page-actions">
                    <BoardButton editing={editing} onToggle={() => setEditing((e) => !e)} />
                    <button className="btn" onClick={() => navigate("/company")}><Icon name="home" />Home</button>
                </div>
            </div>

            {tabs}
            <PeriodBar choice={choice} period={period} onChange={choose} />

            <div className="mt">
                {loadFailed(overview) ? <div className="panel"><div className="panel-body"><LoadError error={overview.error} retry={() => overview.refetch()} what="the company's figures" /></div></div> : (
                    <Board id="company-overview" editing={editing} onDone={() => setEditing(false)} cards={[
                        { key: "keeps", label: "Company net profit", span: 12, node: <NetProfitBanner t={t} period={period.label} />, spot: "company_keeps" },
                        { key: "across", label: "Key figures", span: 12, node: <KeyFigures t={t} />, spot: "company_across" },
                        { key: "flow", label: "Where the money went", span: 12, node: <MoneyFlow t={t} period={period.label} days={days} />, spot: "company_flow" },
                        ...(t?.domains ?? []).map((d) => ({
                            key: d.domain, label: label(d.domain), span: 6,
                            node: <BusinessCard d={d} period={period.label} onManage={permissions.canSeeDomain(d.domain as Domain) ? () => navigate(domainHome(permissions, d.domain as Domain)) : undefined} />,
                            spot: d.domain === "design" ? "company_design" as const : d.domain === "execution" ? "company_execution" as const : undefined,
                        })),
                    ]} />
                )}
            </div>
        </>
    );
}
