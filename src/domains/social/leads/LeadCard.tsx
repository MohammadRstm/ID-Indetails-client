import { fmtDate, fmtTime, relTime } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { clickable } from "@/shared/utils/clickable";
import { cx } from "@/shared/utils/cx";
import LeadContact from "./LeadContact";
import { initialsOf, isWaiting, questionLabel } from "./leadRules";
import { LEAD_STATUS, type LeadRow } from "./leadsApi";

const SHOWN_ANSWERS = 3;

/**
 * A lead as a card: who, what they want (their answers), how fresh, and one tap to call, WhatsApp or email them. On an
 * ad's own page the ad it came from goes without saying, so it is left out.
 */
export default function LeadCard({ lead, onOpen, showCampaign = true }: { lead: LeadRow; onOpen: () => void; showCampaign?: boolean }) {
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
                            {relTime(lead.sentAt)}{showCampaign && (lead.campaignName ?? lead.formName) && <> · {lead.campaignName ?? lead.formName}</>}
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
