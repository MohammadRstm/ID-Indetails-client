import type { Schemas } from "@/api/types";
import { money } from "@/shared/format/money";
import { DOMAIN_LABEL } from "@/shared/format/labels";
import { fmtDate, fmtDayDate, fmtDur, fmtH, fmtMonthY, fmtTime } from "@/shared/format/time";
import type { IconName } from "@/shared/icons/icons";
import { holidayDaysText } from "../holidays/holidayCalendar";

export type FeedEvent = Schemas["ActivityItemResponse"];

/** Names of people the feed mentions by id (a project's new owner, whose pay changed). */
export type NameOf = (userId: number) => string | undefined;

type Payload = Record<string, unknown>;
type Words = { icon: IconName; text: (e: FeedEvent, p: Payload, names: NameOf) => string };

const str = (v: unknown) => (typeof v === "string" && v ? v : null);
const num = (v: unknown) => (typeof v === "number" ? v : null);
const project = (e: FeedEvent) => e.project?.name || "a project";
const client = (e: FeedEvent) => e.client?.name || "a client";
/** " - $1,200", or nothing when the amount is hidden (no financial:view). */
const dash = (amount: number | null, currency?: string | null) => (amount == null ? "" : ` - ${money.fmt(amount, currency ?? "USD")}`);
const quoted = (v: unknown) => (str(v) ? ` “${str(v)}”` : "");
const person = (p: Payload, names: NameOf, key: string, fallback: string) => {
    const id = num(p[key]);
    return (id != null && names(id)) || fallback;
};
const email = (p: Payload) => str(p.email) ?? "a client";
/** What a publish changed, from the counts its event carries: " (2 new, 1 updated, 1 removed)", or nothing without them. */
const published = (p: Payload) => {
    const said = ([[num(p.added), "new"], [num(p.updated), "updated"], [num(p.removed), "removed"]] as const)
        .filter(([n]) => n != null && n > 0)
        .map(([n, word]) => `${n} ${word}`);
    return said.length > 0 ? ` (${said.join(", ")})` : "";
};
const subject = (e: FeedEvent, names: NameOf) => (e.subjectId != null && names(e.subjectId)) || "an employee";
const entryLength = (p: Payload) => (num(p.minutes) != null ? `a ${fmtDur(num(p.minutes)!)} entry` : "an entry");
const from = (v: unknown) => (str(v) ? ` from ${fmtDate(str(v)!)}` : "");
/** How much of a month was excused: "7h", "3 days off", "all of September 2026". Older events only say the kind. */
const excused = (p: Payload) => {
    const month = str(p.month) ? fmtMonthY(str(p.month)!) : "the month";
    const minutes = num(p.minutes);
    const days = num(p.days);
    const amount = p.kind === "WholeMonth" ? `all of ${month}`
        : p.kind === "Days" ? `${days ? `${days} ${days === 1 ? "day" : "days"}` : "days"} off in ${month}`
            : `${minutes != null ? fmtH(minutes) : "some hours"} in ${month}`;
    return `${amount}${p.isPaid === false ? ", unpaid" : ""}`;
};
/** The days of a time-off event: " from Oct 12 to Oct 16". */
const offDays = (p: Payload) => (str(p.firstDay) && str(p.lastDay) ? ` from ${fmtDate(str(p.firstDay)!)} to ${fmtDate(str(p.lastDay)!)}` : "");
const withPay = (p: Payload) => (p.isPaid === true ? " with pay" : p.isPaid === false ? " without pay" : "");
/** An engineer's internal draft by its title. */
const draftOf = (p: Payload) => (str(p.title) ? `the draft "${str(p.title)}"` : "a BOQ draft");
/** A BOQ or VO by its number (BQ-2026-001), or by its kind when the event carries none. */
const boq = (p: Payload) => str(p.number) ?? (p.kind === "vo" ? "a VO" : "a client BOQ");
/** What a payment's account label changed from and to, as the event carries them (names, or null for none). */
const relabelled = (p: Payload, amount: number | null) => {
    const payment = amount == null ? "a payment" : `a ${money.fmt(amount)} payment`;
    const to = str(p.label), was = str(p.previousLabel);
    return to && was ? `moved ${payment} from ${was} to ${to}`
        : to ? `filed ${payment} under ${to}`
            : was ? `cleared the ${was} label from ${payment}`
                : `changed the label of ${payment}`;
};
const listed = (v: unknown) => (Array.isArray(v) ? v.filter((n) => typeof n === "string").join(", ") : "");
/** What setting a site's work types changed: " - added Paint, HVAC; took off Furniture", or nothing when only dates or weights moved. */
const itemsChanged = (p: Payload) => {
    const added = listed(p.added), removed = listed(p.removed);
    const said = [added && `added ${added}`, removed && `took off ${removed}`].filter(Boolean);
    return said.length > 0 ? ` - ${said.join("; ")}` : "";
};
/** " on Sep 20" for the day supervision was taken, when the event carries it (not without financial:view). */
const takenOn = (p: Payload) => (str(p.takenOn) ? ` on ${fmtDate(str(p.takenOn)!)}` : "");
/** A company expense's name, and the details its event carries. */
const overhead = (p: Payload) => ({ name: str(p.name) ?? "a company expense", currency: str(p.currency) ?? "USD", d: (p.details ?? {}) as Payload });

/*
 * What each recorded event says, after the name of whoever did it (the prototype's EVENT_STYLE). Amounts
 * come only to people with financial:view, so every sentence reads as well without them.
 */
const WORDS: Record<string, Words> = {
    // work
    work_entry_logged: { icon: "clock", text: (e, p) => `logged ${num(p.minutes) != null ? fmtDur(num(p.minutes)!) : "work"} on ${project(e)}` },
    work_entry_updated: { icon: "edit", text: (e, p) => `edited ${entryLength(p)} on ${project(e)}` },
    work_entry_deleted: { icon: "trash", text: (e, p) => `deleted ${entryLength(p)} on ${project(e)}` },
    work_entry_restored: { icon: "refresh", text: (e, p) => `restored ${entryLength(p)} on ${project(e)}` },
    work_entry_refused: { icon: "x", text: (e, p) => `refused ${num(p.minutes) != null ? fmtDur(num(p.minutes)!) : "hours"} logged on ${project(e)}` },
    work_entry_refusal_undone: { icon: "refresh", text: (e, p) => `undid the refusal of ${num(p.minutes) != null ? fmtDur(num(p.minutes)!) : "hours"} on ${project(e)}` },
    work_entry_refusal_opened: { icon: "clock", text: (e, p) => `let ${num(p.minutes) != null ? fmtDur(num(p.minutes)!) : "hours"} refused on ${project(e)} be logged again` },
    work_entry_commented: { icon: "chat", text: (e) => `commented on work on ${project(e)}` },

    // time off (the person is the subject; only those who decide it see these)
    time_off_requested: { icon: "calendar", text: (_e, p) => `asked for time off${offDays(p)}` },
    time_off_withdrawn: { icon: "x", text: (_e, p) => `took back their request for time off${offDays(p)}` },
    time_off_approved: { icon: "checkCircle", text: (e, p, names) => `approved time off for ${subject(e, names)}${offDays(p)}${withPay(p)}` },
    time_off_declined: { icon: "x", text: (e, p, names) => `declined time off for ${subject(e, names)}${offDays(p)}` },
    time_off_expired: { icon: "clock", text: (e, p, names) => `${subject(e, names)}'s request for time off${offDays(p)} expired undecided` },
    time_off_rejected: { icon: "refresh", text: (e, p, names) => `took back ${subject(e, names)}'s time off${str(p.endedOn) ? ` from ${fmtDate(str(p.endedOn)!)}` : ""}` },
    time_off_changed: {
        icon: "edit",
        text: (e, p, names) => `changed ${subject(e, names)}'s time off${str(p.firstDay) && str(p.lastDay) ? `: now ${fmtDate(str(p.firstDay)!)} to ${fmtDate(str(p.lastDay)!)}` : ""}${withPay(p)}${str(p.reason) ? ` (${str(p.reason)})` : ""}`,
    },
    time_off_ended: { icon: "refresh", text: (e, p, names) => `${subject(e, names)}'s time off was cut short${str(p.endedOn) ? ` on ${fmtDate(str(p.endedOn)!)}` : ""}` },

    // projects
    project_created: { icon: "plus", text: (e) => `created project ${project(e)}` },
    project_updated: {
        icon: "edit",
        text: (e, p) => (p.change === "photo" ? `changed ${project(e)}'s photo` : p.change === "photo_removed" ? `took ${project(e)}'s photo off` : `updated ${project(e)}'s details`),
    },
    // salary advances (the person is the subject; only super admins see these, and never an amount)
    salary_advance_requested: { icon: "card", text: () => "asked for a salary advance" },
    salary_advance_withdrawn: { icon: "x", text: () => "took back their request for a salary advance" },
    salary_advance_approved: { icon: "checkCircle", text: (e, _p, names) => `approved ${subject(e, names)}'s salary advance` },
    salary_advance_declined: { icon: "x", text: (e, _p, names) => `declined ${subject(e, names)}'s request for a salary advance` },
    salary_advance_recorded: { icon: "card", text: (e, _p, names) => `recorded a salary advance for ${subject(e, names)}` },
    salary_advance_months_changed: { icon: "calendar", text: (e, _p, names) => `changed the months of ${subject(e, names)}'s salary advance` },
    salary_advance_cancelled: { icon: "x", text: (e, _p, names) => `cancelled ${subject(e, names)}'s salary advance` },
    salary_advance_settled: {
        icon: "checkCircle",
        text: (e, p, names) => (p.settledKind === "written_off" ? `wrote off the rest of ${subject(e, names)}'s salary advance`
            : p.settledKind === "cash" ? `settled what was left of ${subject(e, names)}'s salary advance in cash`
                : `settled ${subject(e, names)}'s salary advance`),
    },
    project_owner_set: {
        icon: "user",
        text: (e, p, names) => {
            const from = num(p.prevOwnerId) != null ? names(num(p.prevOwnerId)!) : undefined;
            return `made ${person(p, names, "ownerId", "someone")} the owner of ${project(e)}${from ? ` (was ${from})` : ""}`;
        },
    },
    project_client_set: { icon: "briefcase", text: (e, p) => (p.clientId != null ? `${project(e)} assigned to ${client(e)}` : `${project(e)} set as an internal project`) },
    project_hold: { icon: "pause", text: (e) => `put ${project(e)} on hold` },
    project_resumed: { icon: "play", text: (e) => `resumed ${project(e)}` },
    project_completed: { icon: "checkCircle", text: (e) => `marked ${project(e)} as completed` },
    project_archived: { icon: "archive", text: (e) => `archived ${project(e)}` },
    project_reopened: { icon: "refresh", text: (e) => `reopened ${project(e)}` },
    // the client portal (the payload names the client's address; accepting has no staff actor)
    portal_client_invited: { icon: "send", text: (e, p) => `invited ${email(p)} to follow ${project(e)} in the client portal` },
    portal_invitation_resent: { icon: "send", text: (e, p) => `sent ${email(p)} a new client portal invitation for ${project(e)}` },
    portal_invitation_revoked: { icon: "x", text: (e, p) => `cancelled ${email(p)}'s client portal invitation for ${project(e)}` },
    portal_invitation_accepted: { icon: "checkCircle", text: (e, p) => `${email(p)} accepted the invitation and can now follow ${project(e)} in the client portal` },
    portal_access_granted: { icon: "userPlus", text: (e, p) => `gave ${email(p)} access to ${project(e)} in the client portal` },
    portal_access_revoked: { icon: "x", text: (e, p) => `ended ${email(p)}'s client portal access to ${project(e)}` },
    portal_published: { icon: "send", text: (e, p) => `published the client portal of ${project(e)}${published(p)}` },
    progress_set: {
        icon: "trendUp",
        text: (e) => (e.amount == null ? `updated ${project(e)}'s progress`
            : `set ${project(e)} progress to ${e.amount}%${e.prevAmount != null ? ` (was ${e.prevAmount}%)` : ""}`),
    },
    work_items_set: { icon: "list", text: (e, p) => `set the work types of ${project(e)}${itemsChanged(p)}` },
    work_item_progress_set: {
        icon: "trendUp",
        text: (e, p) => `corrected ${str(p.name) ?? "a work type"} on ${project(e)}${num(p.progressPct) != null ? ` to ${num(p.progressPct)}%` : ""}`
            + `${num(p.previousPct) != null ? ` (was ${num(p.previousPct)}%)` : ""}${str(p.reason) ? ` - ${str(p.reason)}` : ""}`,
    },
    work_type_changed: { icon: "list", text: (_, p) => (str(p.name) ? `${str(p.change) ?? "changed"} the work type${quoted(p.name)}` : "reordered the work types") },
    requirement_added: { icon: "plus", text: (e, p) => `added${quoted(p.text)} to ${project(e)}'s requirements` },
    requirement_updated: { icon: "edit", text: (e, p) => `edited${quoted(p.text) || " a requirement"} on ${project(e)}` },
    requirement_done: { icon: "checkCircle", text: (e, p) => `completed${quoted(p.text) || " a requirement"} on ${project(e)}` },
    requirement_reopened: { icon: "refresh", text: (e, p) => `reopened${quoted(p.text) || " a requirement"} on ${project(e)}` },
    requirement_deleted: { icon: "trash", text: (e, p) => `removed${quoted(p.text) || " a requirement"} from ${project(e)}` },
    meeting_created: {
        icon: "calendar",
        text: (e, p) => {
            const at = str(p.startsAt);
            return `scheduled a meeting on ${project(e)}${str(p.topic) ? ` · ${str(p.topic)}` : ""}${at ? `, ${fmtDayDate(at)} at ${fmtTime(at)}` : ""}`;
        },
    },
    meeting_updated: { icon: "calendar", text: (e, p) => `updated a meeting on ${project(e)}${str(p.topic) ? ` · ${str(p.topic)}` : ""}` },
    meeting_deleted: { icon: "x", text: (e, p) => `cancelled a meeting on ${project(e)}${str(p.topic) ? ` · ${str(p.topic)}` : ""}` },
    client_added: { icon: "briefcase", text: (e) => `added ${client(e)} as a client` },
    client_updated: { icon: "edit", text: (e) => `updated ${client(e)}'s details` },
    client_archived: { icon: "archive", text: (e) => `archived ${client(e)}` },
    client_restored: { icon: "refresh", text: (e) => `restored ${client(e)}` },
    client_deleted: { icon: "trash", text: (e) => `deleted ${client(e)}` },

    // money
    revenue_set: { icon: "card", text: (e) => (e.amount == null ? `set the customer payment for ${project(e)}` : `set the customer payment for ${project(e)} to ${money.fmt(e.amount)}`) },
    revenue_changed: {
        icon: "card",
        text: (e) => (e.amount == null ? `changed the payment for ${project(e)}`
            : `changed the payment for ${project(e)} from ${money.fmt(e.prevAmount ?? 0)} to ${money.fmt(e.amount)}`),
    },
    // a new version of a project's cost budget: its total in the amount (financial:view), its number in the payload
    budget_set: {
        icon: "card",
        text: (e, p) => `set ${num(p.version) != null ? `budget version ${num(p.version)}` : "a budget"} for ${project(e)}${dash(e.amount)}`,
    },
    project_fee_set: { icon: "card", text: (e) => `set ${project(e)}'s fee${e.amount == null ? "" : ` to ${money.fmt(e.amount)}`}` },
    permits_set: { icon: "card", text: (e) => `set ${project(e)}'s permits${e.amount == null ? "" : ` to ${money.fmt(e.amount)}`}` },
    design_vo_tva_set: {
        icon: "card",
        text: (e, p) => p.chargesTva === true
            ? `added TVA to ${str(p.number) ?? "a variation order"} on ${project(e)}`
            : `took the TVA off ${str(p.number) ?? "a variation order"} on ${project(e)}`,
    },
    // material_markup_set and material_priced are no longer recorded (client prices and the markup are gone); older events stay in the feed
    material_markup_set: { icon: "card", text: (e, p) => `changed the material markup on ${project(e)}${num(p.markup) != null ? ` to ${money.pct(num(p.markup)!)}` : ""}` },
    expense_added: { icon: "plus", text: (e, p) => `added ${e.amount == null ? "an" : `a ${money.fmt(e.amount, str(p.currency) ?? "USD")}`} expense to ${project(e)}${str(p.label) ? ` - ${str(p.label)}` : ""}` },
    expense_removed: { icon: "trash", text: (e, p) => `removed ${e.amount == null ? "an" : `a ${money.fmt(e.amount, str(p.currency) ?? "USD")}`} expense from ${project(e)}` },
    // a site expense's amount is in its own currency, which its event carries (older events have none: dollars)
    material_added: { icon: "plus", text: (e, p) => `added ${str(p.name) ?? "an expense"} to ${project(e)}${dash(e.amount, str(p.currency))}` },
    material_updated: { icon: "edit", text: (e, p) => `updated ${str(p.name) ?? "an expense"} on ${project(e)}${dash(e.amount, str(p.currency))}` },
    material_removed: { icon: "trash", text: (e, p) => `removed ${str(p.name) ?? "an expense"} from ${project(e)}` },
    material_priced: { icon: "card", text: (e, p) => `priced ${str(p.name) ?? "a material"} on ${project(e)}${e.amount == null ? "" : ` at ${money.fmt(e.amount)}`}` },
    labour_week_submitted: { icon: "userPlus", text: (e, p) => `reported labour for ${project(e)}${str(p.weekStart) ? ` - week of ${fmtDate(str(p.weekStart)!)}` : ""}${dash(e.amount)}` },
    labour_week_updated: { icon: "edit", text: (e, p) => `updated the labour for ${project(e)}${str(p.weekStart) ? ` - week of ${fmtDate(str(p.weekStart)!)}` : ""}${dash(e.amount)}` },
    labour_defaults_set: {
        icon: "user",
        text: (e, p) => `changed the labour defaults on ${project(e)}${num(p.workers) != null ? ` to ${num(p.workers)} workers` : ""}${e.amount == null ? "" : ` at ${money.fmt(e.amount)} a day`}`,
    },
    project_finalized: { icon: "checkCircle", text: (e) => `closed ${project(e)}${e.amount == null ? "" : ` at ${money.fmt(e.amount)} revenue`}` },
    project_deleted: { icon: "trash", text: (_e, p) => `deleted the project${quoted(p.title)}, made by mistake` },
    owed_excused: { icon: "card", text: (e) => `excused ${e.amount == null ? "what the client still owed" : `the ${money.fmt(e.amount)} the client still owed`} on ${project(e)}` },
    owed_written_off: { icon: "card", text: (e) => `wrote off ${e.amount == null ? "what the client never paid" : `the ${money.fmt(e.amount)} the client never paid`} on ${project(e)}` },

    // billing
    invoice_created: {
        icon: "file",
        text: (e, p) => `drafted ${str(p.number) ? `invoice ${str(p.number)}` : "an invoice"} for ${project(e)}${dash(e.amount)}${str(p.sendOn) ? `, to go out on ${fmtDate(str(p.sendOn)!)}` : ""}`,
    },
    invoice_scheduled: {
        icon: "calendar",
        text: (e, p) => (str(p.sendOn) ? `scheduled a draft invoice for ${project(e)} to go out on ${fmtDate(str(p.sendOn)!)}` : `cancelled the schedule of a draft invoice for ${project(e)}`),
    },
    invoice_updated: { icon: "edit", text: (e) => `edited a draft invoice for ${project(e)}${dash(e.amount)}` },
    invoice_discarded: { icon: "trash", text: (e) => `discarded a draft invoice for ${project(e)}` },
    invoice_issued: { icon: "file", text: (e, p) => `issued ${str(p.number) ?? "an invoice"} for ${project(e)}${dash(e.amount)}${p.automatic ? ", as scheduled" : ""}` },
    invoice_sent: {
        icon: "send",
        text: (e, p) => (typeof p.reminder === "number"
            ? `Reminder ${p.reminder} for ${str(p.number) ?? "an overdue invoice"} was emailed to ${client(e)}`
            : `sent ${str(p.number) ?? "an invoice"} to ${client(e)}${p.channel === "whatsapp" ? " on WhatsApp" : p.channel === "email" ? " by email" : ""}${p.automatic ? ", as scheduled" : ""}`),
    },
    invoice_voided: { icon: "x", text: (_e, p) => `voided ${str(p.number) ?? "an invoice"}${str(p.reason) ? ` - ${str(p.reason)}` : ""}` },
    payment_recorded: {
        icon: "card",
        text: (e, p) => `recorded ${e.amount == null ? "a payment" : money.fmt(e.amount)} received from ${client(e)}${str(p.invoiceNumber) ? ` against ${str(p.invoiceNumber)}` : " on account"}`,
    },
    payment_applied: { icon: "card", text: (_e, p) => `applied a payment to ${str(p.invoiceNumber) ?? "an invoice"}` },
    payment_label_set: { icon: "edit", text: (e, p) => relabelled(p, e.amount) },
    payment_voided: { icon: "x", text: (e, p) => `voided ${e.amount == null ? "a" : `a ${money.fmt(e.amount)}`} payment${str(p.reason) ? ` - ${str(p.reason)}` : ""}` },
    supervision_taken: {
        icon: "card",
        text: (e, p) => `recorded ${e.amount == null ? "supervision" : `${money.fmt(e.amount)} of supervision`} taken from ${project(e)}${takenOn(p)}${str(p.note) ? ` - ${str(p.note)}` : ""}`,
    },
    supervision_withdrawal_removed: {
        icon: "trash",
        text: (e, p) => `removed ${e.amount == null ? "a record of" : `${money.fmt(e.amount)} of`} supervision taken${takenOn(p)} from ${project(e)}`,
    },
    boq_created: { icon: "file", text: (e, p) => `drafted ${boq(p)} for ${project(e)}${dash(e.amount)}` },
    boq_submitted: { icon: "send", text: (e, p) => `submitted ${draftOf(p)} to ${project(e)}` },
    boq_submission_withdrawn: { icon: "x", text: (e, p) => `withdrew ${draftOf(p)} from ${project(e)}` },
    boq_changes_kept: { icon: "checkCircle", text: (e, p) => `kept the changes made to ${draftOf(p)} on ${project(e)}` },
    boq_sent: {
        icon: "send",
        text: (e, p) => `sent ${boq(p)} to ${client(e)}${p.channel === "whatsapp" ? " on WhatsApp" : p.channel === "email" ? " by email" : ""}`,
    },
    boq_agreed: { icon: "checkCircle", text: (e, p) => `agreed ${boq(p)} on ${project(e)}${dash(e.amount)}` },
    boq_agreement_withdrawn: { icon: "x", text: (e, p) => `withdrew the agreement of ${boq(p)} on ${project(e)}${str(p.reason) ? ` - ${str(p.reason)}` : ""}` },
    billing_settings_updated: { icon: "settings", text: () => "updated the billing settings" },
    // the daily feed's rate has no actor, so it says on its own what happened
    exchange_rate_set: {
        icon: "card",
        text: (e, p) => {
            const rate = e.amount == null ? "" : ` to ${e.amount.toLocaleString("en-US")} per USD`;
            return p.automatic === true ? `The ${str(p.currency) ?? "exchange"} rate was set automatically${rate}` : `set the ${str(p.currency) ?? "exchange"} rate${rate}`;
        },
    },

    // people
    employee_updated: { icon: "edit", text: (e, _p, names) => (e.subjectId === e.actor?.id ? "updated their profile" : `updated ${subject(e, names)}'s profile`) },
    employee_deactivated: { icon: "lock", text: (e, _p, names) => `deactivated ${subject(e, names)}` },
    employee_reactivated: { icon: "refresh", text: (e, _p, names) => `reactivated ${subject(e, names)}` },
    support_staff_added: { icon: "userPlus", text: (e, _p, names) => `added ${subject(e, names)} as support staff` },
    sessions_ended: { icon: "lock", text: (e, _p, names) => `ended every session of ${subject(e, names)} and suspended their sign-in` },
    sign_in_restored: { icon: "refresh", text: (e, _p, names) => `restored ${subject(e, names)}'s sign-in` },
    employee_email_changed: { icon: "mail", text: (e, _p, names) => (e.subjectId === e.actor?.id ? "changed their sign-in address" : `changed ${subject(e, names)}'s sign-in address`) },
    role_changed: { icon: "shield", text: (e, p, names) => `changed ${subject(e, names)}'s access${str(p.to) ? ` to ${str(p.to)!.replace("_", " ")}` : ""}` },
    employee_moved: { icon: "arrowRight", text: (e, p, names) => `moved ${subject(e, names)} to ${DOMAIN_LABEL[str(p.to) ?? ""] ?? "another business"}` },
    employee_hybrid_changed: { icon: "building", text: (e, p, names) => (p.isHybrid === true ? `let ${subject(e, names)} work in Execution too` : `set ${subject(e, names)} to work in Design only`) },
    pay_changed: { icon: "card", text: (e, p, names) => `changed ${subject(e, names)}'s pay${str(p.effectiveFrom) ? ` from ${fmtDate(str(p.effectiveFrom)!)}` : ""}` },
    team_created: { icon: "people", text: (_e, p) => `created the ${str(p.name) ?? "new"} department` },
    team_renamed: { icon: "edit", text: (_e, p) => `renamed the ${str(p.from) ?? ""} department to ${str(p.to) ?? "a new name"}` },
    team_deleted: { icon: "trash", text: (_e, p) => `deleted the ${str(p.name) ?? ""} department` },
    permission_granted: { icon: "shield", text: (e, _p, names) => `changed ${subject(e, names)}'s permissions` },
    permission_revoked: { icon: "shield", text: (e, _p, names) => `changed ${subject(e, names)}'s permissions` },
    permission_reset: { icon: "shield", text: (e, _p, names) => `reset ${subject(e, names)}'s permissions` },
    role_auto_promoted: { icon: "shield", text: (e, _p, names) => `${subject(e, names)}'s access changed with their permissions` },
    role_auto_demoted: { icon: "shield", text: (e, _p, names) => `${subject(e, names)}'s access changed with their permissions` },

    // hours and schedules
    schedule_changed: {
        icon: "calendar",
        text: (e, p, names) => (p.followsDefault === true
            ? `put ${subject(e, names)} back on the company's working hours${from(p.effectiveFrom)}`
            : `changed ${subject(e, names)}'s working hours${from(p.effectiveFrom)}`),
    },
    working_time_changed: { icon: "clock", text: (_e, p) => `changed the company's working hours${from(p.effectiveFrom)}` },
    // a company holiday added, changed or removed: the event keeps its name and days
    holiday_changed: {
        icon: "sun",
        text: (_e, p) => {
            const name = str(p.name) ? `the company holiday “${str(p.name)}”` : "a company holiday";
            const days = Array.isArray(p.days) ? holidayDaysText(p.days.filter((d): d is string => typeof d === "string")) : "";
            const on = days ? ` (${days})` : "";
            return p.change === "removed" ? `removed ${name}${on}` : p.change === "added" ? `added ${name}${on}` : `changed ${name}${on}`;
        },
    },
    hours_excused: { icon: "checkCircle", text: (e, p, names) => `excused ${subject(e, names)} for ${excused(p)}` },
    hours_excuse_removed: { icon: "x", text: (e, p, names) => `removed ${subject(e, names)}'s excuse for ${excused(p)}` },
    hours_excuse_reduced: {
        icon: "checkCircle",
        text: (e, p, names) => {
            const days = Array.isArray(p.days) ? p.days.length : 0;
            const took = days ? `${days} ${days === 1 ? "day" : "days"}` : fmtH(num(p.minutes) ?? 0);
            return `logged hours in place of an excuse: ${took} came off ${subject(e, names)}'s excuse in ${str(p.month) ? fmtMonthY(str(p.month)!) : "the month"}`;
        },
    },
    month_reopened: { icon: "calendar", text: (_e, p) => `reopened ${str(p.month) ? fmtMonthY(str(p.month)!) : "a past month"} for logging${str(p.openUntil) ? ` until ${fmtDate(str(p.openUntil)!)}` : ""}` },
    month_reopen_ended: { icon: "lock", text: (_e, p) => `locked ${str(p.month) ? fmtMonthY(str(p.month)!) : "a reopened month"} again` },

    // company expenses (the payload names the line; amounts only for financial:view)
    overhead_added: {
        icon: "plus",
        text: (e, p) => {
            const o = overhead(p);
            return o.d.replaces != null ? `carried ${o.name} on in ${o.currency}${dash(e.amount, o.currency)}` : `added ${o.name} to the company expenses${dash(e.amount, o.currency)}`;
        },
    },
    overhead_updated: { icon: "edit", text: (_e, p) => `updated ${overhead(p).name}'s details` },
    overhead_amount_changed: {
        icon: "card",
        text: (e, p) => {
            const o = overhead(p);
            return `changed ${o.name}'s monthly cost${e.amount == null ? "" : ` to ${money.fmt(e.amount, o.currency)}`}${str(o.d.fromMonth) ? ` from ${fmtMonthY(str(o.d.fromMonth)!)}` : ""}`;
        },
    },
    overhead_currency_changed: {
        icon: "card",
        text: (_e, p) => {
            const o = overhead(p);
            // either the line changed currency, or it ended and a new line carries on in the new one
            return str(o.d.previousCurrency) ? `changed ${o.name} from ${str(o.d.previousCurrency)} to ${o.currency}`
                : `ended ${o.name} in ${o.currency}${str(o.d.endedOn) ? ` on ${fmtDate(str(o.d.endedOn)!)}` : ""} to change its currency`;
        },
    },
    overhead_cancelled: { icon: "pause", text: (_e, p) => { const o = overhead(p); return `cancelled ${o.name}${str(o.d.endedOn) ? `, ending ${fmtDate(str(o.d.endedOn)!)}` : ""}`; } },
    overhead_resumed: { icon: "play", text: (_e, p) => `resumed ${overhead(p).name}` },
    overhead_removed: { icon: "trash", text: (_e, p) => `removed ${overhead(p).name} from the company expenses` },

    // settings
    domain_settings_updated: { icon: "settings", text: (e) => `updated the ${DOMAIN_LABEL[e.domain ?? ""] ?? "domain"} settings` },
    company_settings_updated: { icon: "settings", text: () => "updated the company settings" },
};

const FALLBACK: Words = { icon: "info", text: (e) => e.kind.replace(/_/g, " ") };

export function feedWords(e: FeedEvent, names: NameOf): { icon: IconName; text: string } {
    const w = WORDS[e.kind] ?? FALLBACK;
    const payload = e.payload && typeof e.payload === "object" ? (e.payload as Payload) : {};
    return { icon: w.icon, text: w.text(e, payload, names) };
}
