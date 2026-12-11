import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { whatsAppNumber } from "./leadRules";

type Props = { phone: string | null; email: string | null; name: string | null; big?: boolean };

/** Call, WhatsApp and Email a lead in one tap; a way they gave no detail for isn't offered. */
export default function LeadContact({ phone, email, name, big }: Props) {
    const wa = whatsAppNumber(phone);
    const who = name ?? "the lead";
    // the card itself opens the lead; these must not
    const stop = (e: React.MouseEvent | React.KeyboardEvent) => e.stopPropagation();
    if (!phone && !email) return <span className="muted">No phone or email</span>;
    return (
        <span className={cx("lead-contact", big && "big")} onClick={stop} onKeyDown={stop}>
            {phone && <a className="btn btn-sm" href={`tel:${phone}`} aria-label={`Call ${who}`}><Icon name="phone" />Call</a>}
            {wa && <a className="btn btn-sm" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${who}`}><Icon name="chat" />WhatsApp</a>}
            {email && <a className="btn btn-sm" href={`mailto:${email}`} aria-label={`Email ${who}`}><Icon name="mail" />Email</a>}
        </span>
    );
}
