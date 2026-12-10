import { useRef, useState } from "react";
import { loadFailed } from "@/api/queryState";
import Pager from "@/shared/components/Data-Tables/Pager";
import Panel, { PageHead } from "@/shared/components/Data/Panel";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { ChipGroup, SearchInput } from "@/shared/components/Forms/Filters";
import { fmtDate, fmtTime, relTime } from "@/shared/format/time";
import useDebounce from "@/shared/hooks/useDebounce";
import Icon from "@/shared/icons/Icon";
import { clickable } from "@/shared/utils/clickable";
import { cx } from "@/shared/utils/cx";
import LeadContact from "./LeadContact";
import { initialsOf, isWaiting, questionLabel } from "./leadRules";
import LeadWindow from "./LeadWindow";
import { LEAD_STATUS, useLeads, type LeadRow, type LeadStatus } from "./leadsApi";

const PAGE_SIZE = 30;

/**
 * The Social media area's Leads page (social_leads:view): everyone who filled in one of the company's ad forms, newest
 * first, as cards with what they want and a way to reach them. Leads are people's details: they show only here, to whoever holds the permission.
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
                                <ul className="lead-grid" aria-label="Leads" style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }}>
                                    {data.items.map((lead) => <LeadCard key={lead.id} lead={lead} onOpen={() => setOpen(lead.id)} />)}
                                </ul>
                            )}
                {data && <Pager page={page} pageSize={PAGE_SIZE} total={data.totalCount} onPage={setPage} anchor={top} />}
            </Panel>
            {open != null && <LeadWindow id={open} onClose={() => setOpen(null)} />}
        </div>
    );
}

const SHOWN_ANSWERS = 3;

/** A lead as a card: who, what they want (their answers), how fresh, and one tap to call, WhatsApp or email them. */
function LeadCard({ lead, onOpen }: { lead: LeadRow; onOpen: () => void }) {
    const status = LEAD_STATUS[lead.status];
    const waiting = isWaiting(lead.status, lead.sentAt);
    const more = lead.answers.length - SHOWN_ANSWERS;
    return (
        <li>
            <div className={cx("lead-card", waiting && "waiting")} {...clickable(onOpen, "button")} aria-label={`Open ${lead.fullName ?? "the lead"}`}>
                <div className="lead-head">
                    <span className="lead-avatar" aria-hidden="true">{initialsOf(lead.fullName)}</span>
                    <span className="lead-who">
                        <strong className="trunc">{lead.fullName ?? <span className="muted">No name</span>}</strong>
                        <span className="muted trunc" title={`${fmtDate(lead.sentAt)}, ${fmtTime(lead.sentAt)}`}>
                            {relTime(lead.sentAt)}{(lead.campaignName ?? lead.formName) && <> · {lead.campaignName ?? lead.formName}</>}
                        </span>
                    </span>
                    <span className={status.badge}>{status.label}</span>
                </div>
                {lead.answers.length > 0 && (
                    <div className="chips" aria-label="What they answered">
                        {lead.answers.slice(0, SHOWN_ANSWERS).map((a, i) => (
                            <span key={i} className="chip lead-answer" title={questionLabel(a.question)}>{a.answer}</span>
                        ))}
                        {more > 0 && <span className="muted">+{more} more</span>}
                    </div>
                )}
                {(waiting || lead.hasNote) && (
                    <div className="lead-flags">
                        {waiting && <span className="badge badge-hold"><Icon name="clock" />Waiting since {fmtDate(lead.sentAt)}</span>}
                        {lead.hasNote && <span className="muted"><Icon name="chat" />Has a note</span>}
                    </div>
                )}
                <span className="grow" />
                <LeadContact phone={lead.phone} email={lead.email} name={lead.fullName} />
            </div>
        </li>
    );
}
