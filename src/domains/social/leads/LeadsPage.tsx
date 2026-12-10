import { useRef, useState } from "react";
import { loadFailed } from "@/api/queryState";
import Pager from "@/shared/components/Data-Tables/Pager";
import Panel, { PageHead } from "@/shared/components/Data/Panel";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { ChipGroup, SearchInput } from "@/shared/components/Forms/Filters";
import { fmtDate, fmtTime } from "@/shared/format/time";
import useDebounce from "@/shared/hooks/useDebounce";
import Icon from "@/shared/icons/Icon";
import { clickable } from "@/shared/utils/clickable";
import LeadWindow from "./LeadWindow";
import { LEAD_STATUS, useLeads, type LeadRow, type LeadStatus } from "./leadsApi";

const PAGE_SIZE = 30;

/**
 * The Social media area's Leads page (social_leads:view): everyone who filled in one of the company's ad forms, newest
 * first, and how each was handled. Leads are people's details: they show only here, to whoever holds the permission.
 */
export default function LeadsPage() {
    const [status, setStatus] = useState<LeadStatus | "all">("all");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState<number | null>(null);
    const top = useRef<HTMLDivElement>(null);
    const searched = useDebounce({ value: search.trim(), debounceTimeMs: 300 });
    const query = useLeads({ status: status === "all" ? undefined : status, search: searched || undefined, page, pageSize: PAGE_SIZE });
    const data = query.data;

    return (
        <div className="page">
            <PageHead title="Leads"
                sub={data ? `${data.newCount === 1 ? "1 new lead" : `${data.newCount} new leads`}. People who filled in one of the company's Facebook instant forms.`
                    : "People who filled in one of the company's Facebook instant forms."} />
            <Panel>
                <div ref={top} />
                <div className="filters">
                    <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search names, phones, emails" width={240} aria-label="Search the leads" />
                    <ChipGroup value={status} onChange={(v) => { setStatus(v); setPage(1); }} aria-label="Status"
                        options={[{ value: "all" as const, label: "All" }, ...(Object.keys(LEAD_STATUS) as LeadStatus[]).map((s) => ({ value: s, label: LEAD_STATUS[s].label, count: s === "new" ? data?.newCount : undefined }))]} />
                </div>
                {loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the leads" />
                    : !data ? <SkeletonLines lines={5} />
                        : data.items.length === 0 ? <p className="muted">{status !== "all" || searched ? "No lead matches." : "No leads yet. They arrive here from the company's Leads ads."}</p>
                            : (
                                <div className="tbl-wrap" style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }}>
                                    <table className="tbl tbl-min">
                                        <thead>
                                            <tr><th>Name</th><th>Phone</th><th>Email</th><th>From</th><th>Sent</th><th>Status</th></tr>
                                        </thead>
                                        <tbody>
                                            {data.items.map((lead) => <Row key={lead.id} lead={lead} onOpen={() => setOpen(lead.id)} />)}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                {data && <Pager page={page} pageSize={PAGE_SIZE} total={data.totalCount} onPage={setPage} anchor={top} />}
            </Panel>
            {open != null && <LeadWindow id={open} onClose={() => setOpen(null)} />}
        </div>
    );
}

function Row({ lead, onOpen }: { lead: LeadRow; onOpen: () => void }) {
    const status = LEAD_STATUS[lead.status];
    return (
        <tr className="click" {...clickable(onOpen)}>
            <td>
                {lead.fullName ?? <span className="muted">No name</span>}
                {lead.hasNote && <span title="Has a note" aria-label="Has a note"> <Icon name="chat" /></span>}
            </td>
            <td className="nowrap">{lead.phone ?? "–"}</td>
            <td>{lead.email ?? "–"}</td>
            <td>{lead.campaignName ?? lead.formName ?? "–"}</td>
            <td className="nowrap">{fmtDate(lead.sentAt)}, {fmtTime(lead.sentAt)}</td>
            <td className="nowrap"><span className={status.badge}>{status.label}</span></td>
        </tr>
    );
}
