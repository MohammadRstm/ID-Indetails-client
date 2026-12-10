import { useState } from "react";
import { Link } from "react-router";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { canOpen } from "@/app/routing/routeTable";
import ClientModal from "@/domains/shared/clients/ClientModal";
import { useClient } from "@/domains/shared/clients/clientsApi";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import Select from "@/shared/components/Forms/Select";
import Modal from "@/shared/components/Overlays/Modal";
import { DOMAIN_LABEL } from "@/shared/format/labels";
import { fmtDateY, fmtTime } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { LEAD_STATUS, useLead, useUpdateLead, type Lead, type LeadStatus } from "./leadsApi";

const MAX_NOTE = 1000;

/** One lead: what they answered, and how it was handled. Make a client opens the usual client form, filled in. */
export default function LeadWindow({ id, onClose }: { id: number; onClose: () => void }) {
    const query = useLead(id);
    if (!query.data) {
        return (
            <Modal title="Lead" onClose={onClose}>
                {query.isError ? <LoadError error={query.error} retry={() => query.refetch()} what="the lead" /> : <SkeletonLines lines={5} />}
            </Modal>
        );
    }
    return <LeadDetail key={query.data.id} lead={query.data} onClose={onClose} />;
}

function LeadDetail({ lead, onClose }: { lead: Lead; onClose: () => void }) {
    const permissions = usePermissions();
    const update = useUpdateLead(lead.id);
    const [status, setStatus] = useState<LeadStatus>(lead.status);
    const [note, setNote] = useState(lead.note ?? "");
    // the business the new client belongs to: asked only when the caller sees more than one
    const businesses = permissions.visibleDomains;
    const [making, setMaking] = useState<string | null>(null);
    const canMakeClient = permissions.has(P.CLIENT_CREATE) && businesses.length > 0 && lead.clientId == null;
    const changed = status !== lead.status || note.trim() !== (lead.note ?? "");

    // a lead that became a client keeps its client; any other status has none
    const save = () => update.mutate(
        { status, note: note.trim() || null, clientId: status === "became_client" ? lead.clientId : null },
        { onSuccess: () => toast({ text: "Lead saved", icon: "checkCircle" }) },
    );

    const madeClient = (clientId: number) => update.mutate(
        { status: "became_client", note: note.trim() || null, clientId },
        { onSuccess: () => { setStatus("became_client"); toast({ text: "The lead became a client", icon: "checkCircle" }); } },
    );

    // became_client is set by Make a client, never chosen by hand
    const options = (Object.keys(LEAD_STATUS) as LeadStatus[])
        .filter((s) => s !== "became_client" || lead.status === "became_client")
        .map((s) => ({ value: s, label: LEAD_STATUS[s].label }));

    return (
        <>
            <Modal size="md" title={lead.fullName ?? "Lead"} onClose={onClose}
                sub={`${lead.formName ?? "An instant form"}${lead.campaignName ? ` · ${lead.campaignName}` : ""} · Sent ${fmtDateY(lead.sentAt)}, ${fmtTime(lead.sentAt)}`}
                foot={
                    <>
                        <div className="grow">{update.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={update.error} /></span> : null}</div>
                        {canMakeClient && (
                            businesses.length === 1
                                ? <button type="button" className="btn" disabled={update.isPending} onClick={() => setMaking(businesses[0])}><Icon name="userPlus" />Make a client</button>
                                : businesses.map((d) => (
                                    <button key={d} type="button" className="btn" disabled={update.isPending} onClick={() => setMaking(d)}>
                                        <Icon name="userPlus" />Make {/^[AEIOU]/.test(DOMAIN_LABEL[d]) ? "an" : "a"} {DOMAIN_LABEL[d]} client
                                    </button>
                                ))
                        )}
                        <button type="button" className="btn" onClick={onClose}>Close</button>
                        <button type="button" className="btn btn-primary" disabled={!changed || update.isPending} onClick={save}>Save</button>
                    </>
                }>
                <dl className="stack" style={{ gap: 8 }}>
                    <div><dt className="muted">Phone</dt><dd>{lead.phone ? <a className="link" href={`tel:${lead.phone}`}>{lead.phone}</a> : "–"}</dd></div>
                    <div><dt className="muted">Email</dt><dd>{lead.email ? <a className="link" href={`mailto:${lead.email}`}>{lead.email}</a> : "–"}</dd></div>
                    {lead.answers.map((a, i) => <div key={i}><dt className="muted">{a.question}</dt><dd>{a.answer}</dd></div>)}
                    {lead.clientId != null && <div><dt className="muted">Client</dt><dd><ClientLink id={lead.clientId} /></dd></div>}
                    {lead.handledByName && <div><dt className="muted">Handled by</dt><dd>{lead.handledByName}{lead.handledAt && `, ${fmtDateY(lead.handledAt)}`}</dd></div>}
                </dl>
                <div className="grid g-2 mt">
                    <div className="field">
                        <label className="label" htmlFor="lead-status">Status</label>
                        <Select id="lead-status" value={status} options={options} onChange={setStatus} aria-label="Status" disabled={lead.status === "became_client"} />
                    </div>
                </div>
                <div className="field mt-s">
                    <label className="label" htmlFor="lead-note">Note</label>
                    <AutoGrowTextarea id="lead-note" className="textarea" minRows={2} maxRows={8} value={note} maxLength={MAX_NOTE}
                        placeholder="Optional - what was said, when to call back" onChange={(e) => setNote(e.target.value)} />
                </div>
            </Modal>
            {making && (
                <ClientModal domain={making} prefillName={lead.fullName ?? undefined} prefillContacts={{ email: lead.email, phone: lead.phone }} prefillSource="lead_ad"
                    onClose={(saved) => { setMaking(null); if (saved) madeClient(saved.id); }} />
            )}
        </>
    );
}

/** The client a lead became, linked when the caller may open it. */
function ClientLink({ id }: { id: number }) {
    const permissions = usePermissions();
    const client = useClient(permissions.has(P.CLIENT_VIEW) ? id : null);
    const c = client.data;
    if (!c) return <span>A client</span>;
    return permissions.canSeeDomain(c.domain) && canOpen(permissions, c.domain, `clients/${c.id}`)
        ? <Link className="link" to={`/${c.domain}/clients/${c.id}`}>{c.displayName}</Link>
        : <span>{c.displayName}</span>;
}
