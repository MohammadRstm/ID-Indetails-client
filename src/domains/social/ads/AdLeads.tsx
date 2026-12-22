import { useRef, useState } from "react";
import { loadFailed } from "@/api/queryState";
import Pager from "@/shared/components/Data-Tables/Pager";
import Panel from "@/shared/components/Data/Panel";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import LeadCard from "../leads/LeadCard";
import LeadWindow from "../leads/LeadWindow";
import { useLeads } from "../leads/leadsApi";

const PAGE_SIZE = 9;

/** The leads an ad brought, newest first, as the Leads page shows them (social_leads:view). */
export default function AdLeads({ adId }: { adId: number }) {
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState<number | null>(null);
    const top = useRef<HTMLDivElement>(null);
    const query = useLeads({ campaignId: adId, page, pageSize: PAGE_SIZE });
    const data = query.data;
    return (
        <Panel title="Its leads" sub={data ? `${data.totalCount === 1 ? "1 person" : `${data.totalCount} people`} filled in its form.` : "Who filled in its form."}>
            <div ref={top} />
            {loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="its leads" />
                : !data ? <SkeletonLines lines={4} />
                    : data.items.length === 0 ? <p className="muted">No leads from it yet.</p>
                        : (
                            <ul className="lead-grid" aria-label="Its leads" style={{ opacity: query.isPlaceholderData ? 0.6 : 1 }}>
                                {data.items.map((lead) => <LeadCard key={lead.id} lead={lead} showCampaign={false} onOpen={() => setOpen(lead.id)} />)}
                            </ul>
                        )}
            {data && <Pager page={page} pageSize={PAGE_SIZE} total={data.totalCount} onPage={setPage} anchor={top} />}
            {open != null && <LeadWindow id={open} onClose={() => setOpen(null)} />}
        </Panel>
    );
}
