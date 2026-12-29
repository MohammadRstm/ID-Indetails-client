import { describe, expect, it } from "vitest";
import { feedWords, type FeedEvent } from "./feedWords";

const event = (kind: string, extra: Partial<FeedEvent> = {}): FeedEvent => ({
    id: 1, kind, group: "projects", domain: "design", occurredAt: "2026-09-30T08:00:00Z", isDemo: false,
    actor: { id: 2, name: "Nadia Karam" }, project: { id: 4, name: "Beit Misk show apartment" }, client: { id: 3, name: "Hala Rizk" },
    subjectType: null, subjectId: null, amount: null, prevAmount: null, payload: null, workEntry: null,
    ...extra,
});
const names = (id: number) => ({ 3: "Sarah Haddad", 4: "Omar Fares", 9: "Yara Mansour" } as Record<number, string>)[id];
const say = (e: FeedEvent) => feedWords(e, names).text;

describe("what the activity feed says", () => {
    it("gives amounts to people who see money, and reads as well without them", () => {
        expect(say(event("revenue_changed", { amount: 12000, prevAmount: 9500 }))).toBe("changed the payment for Beit Misk show apartment from $9.5k to $12k");
        expect(say(event("revenue_changed"))).toBe("changed the payment for Beit Misk show apartment");
        expect(say(event("payment_recorded", { amount: 4000, payload: { invoiceNumber: "ID-2026-002" } }))).toBe("recorded $4k received from Hala Rizk against ID-2026-002");
        expect(say(event("payment_recorded"))).toBe("recorded a payment received from Hala Rizk on account");
        expect(say(event("progress_set", { amount: 60, prevAmount: 40 }))).toBe("set Beit Misk show apartment progress to 60% (was 40%)");
        expect(say(event("progress_set"))).toBe("updated Beit Misk show apartment's progress");
    });

    it("says what changed in a site's work types and their progress", () => {
        expect(say(event("work_items_set", { payload: { items: 3, added: ["Paint", "HVAC"], removed: ["Furniture"] } })))
            .toBe("set the work types of Beit Misk show apartment - added Paint, HVAC; took off Furniture");
        expect(say(event("work_items_set", { payload: { items: 3, added: [], removed: [] } }))).toBe("set the work types of Beit Misk show apartment");
        expect(say(event("work_item_progress_set", { payload: { name: "Paint", progressPct: 40, previousPct: 60, reason: "Two rooms are open." } })))
            .toBe("corrected Paint on Beit Misk show apartment to 40% (was 60%) - Two rooms are open.");
        expect(say(event("work_item_progress_set"))).toBe("corrected a work type on Beit Misk show apartment");
        expect(say(event("work_type_changed", { project: null, payload: { change: "archived", name: "Paint" } }))).toBe("archived the work type “Paint”");
        expect(say(event("work_type_changed", { project: null, payload: { change: "reordered", name: null } }))).toBe("reordered the work types");
    });

    it("says which budget version was set", () => {
        expect(say(event("budget_set", { amount: 12000, payload: { version: 2 } }))).toBe("set budget version 2 for Beit Misk show apartment - $12k");
        expect(say(event("budget_set", { payload: { version: 1 } }))).toBe("set budget version 1 for Beit Misk show apartment");
    });

    it("names the people an event is about", () => {
        expect(say(event("project_owner_set", { payload: { ownerId: 3, prevOwnerId: 4 } }))).toBe("made Sarah Haddad the owner of Beit Misk show apartment (was Omar Fares)");
        expect(say(event("pay_changed", { subjectType: "user", subjectId: 9, payload: { effectiveFrom: "2026-10-01" } }))).toBe("changed Yara Mansour's pay from Oct 1");
        expect(say(event("pay_changed", { subjectType: "user", subjectId: 99 }))).toBe("changed an employee's pay");
        expect(say(event("employee_updated", { subjectType: "user", subjectId: 2 }))).toBe("updated their profile");
    });

    it("tells a project given a client from one made internal", () => {
        expect(say(event("project_client_set", { payload: { clientId: 3, prevClientId: null } }))).toBe("Beit Misk show apartment assigned to Hala Rizk");
        expect(say(event("project_client_set", { client: null, payload: { clientId: null, prevClientId: 3 } }))).toBe("Beit Misk show apartment set as an internal project");
    });

    it("words logged work and meetings from their payload", () => {
        expect(say(event("work_entry_deleted", { payload: { minutes: 60 } }))).toBe("deleted a 1h 00m entry on Beit Misk show apartment");
        expect(say(event("meeting_created", { payload: { topic: "Client presentation", startsAt: "2026-10-03T07:00:00Z" } })))
            .toBe("scheduled a meeting on Beit Misk show apartment · Client presentation, Sat, Oct 3 at 10:00 AM");
    });

    it("words time off for the people who decide it", () => {
        const sarah = { subjectType: "user", subjectId: 3, project: null };
        const days = { firstDay: "2026-10-12", lastDay: "2026-10-16" };
        const off = (kind: string, payload: object) => say(event(kind, { ...sarah, payload: { requestId: 1, ...days, ...payload } }));
        expect(off("time_off_requested", {})).toBe("asked for time off from Oct 12 to Oct 16");
        expect(off("time_off_withdrawn", {})).toBe("took back their request for time off from Oct 12 to Oct 16");
        expect(off("time_off_approved", { isPaid: true })).toBe("approved time off for Sarah Haddad from Oct 12 to Oct 16 with pay");
        expect(off("time_off_approved", { isPaid: false })).toBe("approved time off for Sarah Haddad from Oct 12 to Oct 16 without pay");
        expect(off("time_off_declined", {})).toBe("declined time off for Sarah Haddad from Oct 12 to Oct 16");
        expect(off("time_off_expired", {})).toBe("Sarah Haddad's request for time off from Oct 12 to Oct 16 expired undecided");
        expect(off("time_off_rejected", { endedOn: "2026-10-14" })).toBe("took back Sarah Haddad's time off from Oct 14");
        expect(off("time_off_changed", { isPaid: false, previousFirstDay: "2026-10-14", reason: "Off from Monday" }))
            .toBe("changed Sarah Haddad's time off: now Oct 12 to Oct 16 without pay (Off from Monday)");
        expect(off("time_off_ended", { endedOn: "2026-10-14" })).toBe("Sarah Haddad's time off was cut short on Oct 14");
    });

    it("words salary advances for the people who decide them, without amounts", () => {
        const sarah = { subjectType: "user", subjectId: 3, project: null, client: null };
        const advance = (kind: string, payload: object = {}) => say(event(kind, { ...sarah, payload: { advanceId: 5, status: "approved", settledKind: null, ...payload } }));
        expect(advance("salary_advance_requested")).toBe("asked for a salary advance");
        expect(advance("salary_advance_withdrawn")).toBe("took back their request for a salary advance");
        expect(advance("salary_advance_approved")).toBe("approved Sarah Haddad's salary advance");
        expect(advance("salary_advance_declined")).toBe("declined Sarah Haddad's request for a salary advance");
        expect(advance("salary_advance_recorded")).toBe("recorded a salary advance for Sarah Haddad");
        expect(advance("salary_advance_months_changed")).toBe("changed the months of Sarah Haddad's salary advance");
        expect(advance("salary_advance_cancelled")).toBe("cancelled Sarah Haddad's salary advance");
        expect(advance("salary_advance_settled", { settledKind: "cash" })).toBe("settled what was left of Sarah Haddad's salary advance in cash");
        expect(advance("salary_advance_settled", { settledKind: "written_off" })).toBe("wrote off the rest of Sarah Haddad's salary advance");
    });

    it("says what was excused from a person's hours, and whether it is paid", () => {
        const sarah = { subjectType: "user", subjectId: 3 };
        const excuse = (payload: object, kind = "hours_excused") => say(event(kind, { ...sarah, project: null, payload: { month: "2026-09-01", isPaid: true, ...payload } }));
        expect(excuse({ kind: "Minutes", minutes: 420, days: 0 })).toBe("excused Sarah Haddad for 7h in September 2026");
        expect(excuse({ kind: "Days", minutes: null, days: 3 })).toBe("excused Sarah Haddad for 3 days off in September 2026");
        expect(excuse({ kind: "Days", minutes: null, days: 1, isPaid: false })).toBe("excused Sarah Haddad for 1 day off in September 2026, unpaid");
        expect(excuse({ kind: "WholeMonth", minutes: null, days: 0 })).toBe("excused Sarah Haddad for all of September 2026");
        expect(excuse({ kind: "Days", minutes: null, days: 3 }, "hours_excuse_removed")).toBe("removed Sarah Haddad's excuse for 3 days off in September 2026");
        // events from before the amount was recorded
        expect(excuse({ kind: "Minutes" })).toBe("excused Sarah Haddad for some hours in September 2026");
        expect(excuse({ kind: "Days" })).toBe("excused Sarah Haddad for days off in September 2026");
    });

    it("words schedule and working-hours changes", () => {
        const sarah = { subjectType: "user", subjectId: 3, project: null };
        expect(say(event("schedule_changed", { ...sarah, payload: { effectiveFrom: "2026-10-01", followsDefault: false } }))).toBe("changed Sarah Haddad's working hours from Oct 1");
        expect(say(event("schedule_changed", { ...sarah, payload: { effectiveFrom: "2026-10-01", followsDefault: true } }))).toBe("put Sarah Haddad back on the company's working hours from Oct 1");
        expect(say(event("working_time_changed", { project: null, payload: { effectiveFrom: "2026-11-01" } }))).toBe("changed the company's working hours from Nov 1");
    });

    it("words company holidays added, changed and removed, with their days", () => {
        const holiday = (payload: Record<string, unknown>) => say(event("holiday_changed", { project: null, subjectType: "holiday", subjectId: 4, payload }));
        expect(holiday({ change: "added", name: "Christmas", days: ["2026-12-25"] })).toBe("added the company holiday “Christmas” (Fri, Dec 25)");
        expect(holiday({ change: "changed", name: "Eid al-Adha", days: ["2027-05-18", "2027-05-16", "2027-05-17"] }))
            .toBe("changed the company holiday “Eid al-Adha” (3 days, May 16 to May 18)");
        expect(holiday({ change: "removed", name: "Christmas", days: ["2026-12-25"] })).toBe("removed the company holiday “Christmas” (Fri, Dec 25)");
        expect(holiday({})).toBe("changed a company holiday");
    });

    it("words company expenses, with their amounts for people who see money", () => {
        const line = (kind: string, details: object | null = null, extra: Partial<FeedEvent> = {}) =>
            say(event(kind, { project: null, subjectType: "overhead_item", subjectId: 5, payload: { name: "Figma", currency: "USD", details }, ...extra }));
        expect(line("overhead_added", null, { amount: 45 })).toBe("added Figma to the company expenses - $45");
        expect(line("overhead_added")).toBe("added Figma to the company expenses");
        expect(line("overhead_amount_changed", { fromMonth: "2026-10-01" }, { amount: 60 })).toBe("changed Figma's monthly cost to $60 from October 2026");
        expect(line("overhead_currency_changed", { previousCurrency: "LBP" })).toBe("changed Figma from LBP to USD");
        expect(line("overhead_currency_changed", { endedOn: "2026-09-30", replacedBy: 6 })).toBe("ended Figma in USD on Sep 30 to change its currency");
        expect(line("overhead_added", { replaces: 5 })).toBe("carried Figma on in USD");
        expect(line("overhead_cancelled", { endedOn: "2026-09-30" })).toBe("cancelled Figma, ending Sep 30");
        expect(line("overhead_resumed")).toBe("resumed Figma");
        expect(line("overhead_removed")).toBe("removed Figma from the company expenses");
    });

    it("words BOQs and VOs by their number, with the total for people who see money", () => {
        const site = { domain: "execution", project: { id: 7, name: "Achrafieh Towers lobby" }, client: { id: 6, name: "Achrafieh Towers SAL" } };
        const boq = (kind: string, payload: Record<string, unknown> | null, extra: Partial<FeedEvent> = {}) => say(event(kind, { ...site, payload, ...extra }));
        expect(boq("boq_created", { kind: "client", number: "BQ-2026-001" }, { amount: 17000 })).toBe("drafted BQ-2026-001 for Achrafieh Towers lobby - $17k");
        expect(boq("boq_created", { kind: "client", number: "BQ-2026-001" })).toBe("drafted BQ-2026-001 for Achrafieh Towers lobby");
        expect(boq("boq_created", { kind: "vo", number: "VO-2026-001" }, { amount: 6500 })).toBe("drafted VO-2026-001 for Achrafieh Towers lobby - $6.5k");
        // an event that doesn't name its number still says which kind it was
        expect(boq("boq_created", { kind: "vo" })).toBe("drafted a VO for Achrafieh Towers lobby");
        expect(boq("boq_created", null)).toBe("drafted a client BOQ for Achrafieh Towers lobby");
        expect(boq("boq_sent", { kind: "client", number: "BQ-2026-001", channel: "email" })).toBe("sent BQ-2026-001 to Achrafieh Towers SAL by email");
        expect(boq("boq_sent", { kind: "client", number: "BQ-2026-001", channel: "whatsapp" })).toBe("sent BQ-2026-001 to Achrafieh Towers SAL on WhatsApp");
        expect(boq("boq_sent", { kind: "vo", number: "VO-2026-001", channel: "download" })).toBe("sent VO-2026-001 to Achrafieh Towers SAL");
        expect(boq("boq_agreed", { kind: "client", number: "BQ-2026-001" }, { amount: 17000 })).toBe("agreed BQ-2026-001 on Achrafieh Towers lobby - $17k");
        expect(boq("boq_agreed", { kind: "client", number: "BQ-2026-001" })).toBe("agreed BQ-2026-001 on Achrafieh Towers lobby");
        expect(boq("boq_agreement_withdrawn", { kind: "client", number: "BQ-2026-001", reason: "The client changed the scope" }))
            .toBe("withdrew the agreement of BQ-2026-001 on Achrafieh Towers lobby - The client changed the scope");
        expect(boq("boq_agreement_withdrawn", { kind: "vo", number: "VO-2026-001" })).toBe("withdrew the agreement of VO-2026-001 on Achrafieh Towers lobby");
        // an engineer's internal draft is named by its title
        expect(boq("boq_submitted", { title: "Lobby quantities", lines: 12 })).toBe('submitted the draft "Lobby quantities" to Achrafieh Towers lobby');
        expect(boq("boq_submitted", null)).toBe("submitted a BOQ draft to Achrafieh Towers lobby");
        expect(boq("boq_submission_withdrawn", { title: "Lobby quantities" })).toBe('withdrew the draft "Lobby quantities" from Achrafieh Towers lobby');
        expect(boq("boq_changes_kept", { title: "Lobby quantities" })).toBe('kept the changes made to the draft "Lobby quantities" on Achrafieh Towers lobby');
    });

    it("words a site expense in its own currency, dollars when the event carries none", () => {
        const site = { domain: "execution", project: { id: 7, name: "Achrafieh Towers lobby" } };
        const expense = (kind: string, payload: Record<string, unknown> | null, extra: Partial<FeedEvent> = {}) =>
            say(event(kind, { ...site, subjectType: "material", subjectId: 3, payload, ...extra }));
        expect(expense("material_added", { name: "Crane hire" }, { amount: 1200 })).toBe("added Crane hire to Achrafieh Towers lobby - $1.2k");
        expect(expense("material_added", { name: "Crane hire", currency: "USD" }, { amount: 1200 })).toBe("added Crane hire to Achrafieh Towers lobby - $1.2k");
        expect(expense("material_added", { name: "Scaffolding", currency: "LBP" }, { amount: 895000 })).toBe("added Scaffolding to Achrafieh Towers lobby - 895k LBP");
        expect(expense("material_updated", { name: "Scaffolding", currency: "LBP" }, { amount: 4500000 })).toBe("updated Scaffolding on Achrafieh Towers lobby - 4.5M LBP");
        // without financial:view there is no amount, whatever the currency
        expect(expense("material_updated", { name: "Scaffolding", currency: "LBP" })).toBe("updated Scaffolding on Achrafieh Towers lobby");
        expect(expense("material_removed", { name: "Crane hire", currency: "LBP" }, { amount: 5 })).toBe("removed Crane hire from Achrafieh Towers lobby");
        expect(expense("material_added", null)).toBe("added an expense to Achrafieh Towers lobby");
    });

    it("words a payment's label: filed, moved or cleared", () => {
        const label = (payload: Record<string, unknown> | null, extra: Partial<FeedEvent> = {}) => say(event("payment_label_set", { subjectType: "payment", subjectId: 5, payload, ...extra }));
        expect(label({ label: "Concrete", previousLabel: null }, { amount: 4000 })).toBe("filed a $4k payment under Concrete");
        expect(label({ label: "Finishing", previousLabel: "Concrete" }, { amount: 4000 })).toBe("moved a $4k payment from Concrete to Finishing");
        expect(label({ label: null, previousLabel: "Concrete" }, { amount: 4000 })).toBe("cleared the Concrete label from a $4k payment");
        // without financial:view there is no amount; an event with no names still reads
        expect(label({ label: "Concrete", previousLabel: null })).toBe("filed a payment under Concrete");
        expect(label(null)).toBe("changed the label of a payment");
    });

    it("words supervision taken and its removal, without the amount or the day for those who don't see money", () => {
        const site = { domain: "execution", project: { id: 7, name: "Achrafieh Towers lobby" }, subjectType: "supervision_withdrawal", subjectId: 2 };
        const taken = (kind: string, payload: Record<string, unknown> | null, extra: Partial<FeedEvent> = {}) => say(event(kind, { ...site, payload, ...extra }));
        expect(taken("supervision_taken", { takenOn: "2026-09-20", note: "First instalment" }, { amount: 300 }))
            .toBe("recorded $300 of supervision taken from Achrafieh Towers lobby on Sep 20 - First instalment");
        expect(taken("supervision_taken", { takenOn: "2026-09-20", note: null }, { amount: 300 })).toBe("recorded $300 of supervision taken from Achrafieh Towers lobby on Sep 20");
        expect(taken("supervision_taken", null)).toBe("recorded supervision taken from Achrafieh Towers lobby");
        expect(taken("supervision_withdrawal_removed", { takenOn: "2026-09-20" }, { amount: 300 })).toBe("removed $300 of supervision taken on Sep 20 from Achrafieh Towers lobby");
        expect(taken("supervision_withdrawal_removed", null)).toBe("removed a record of supervision taken from Achrafieh Towers lobby");
    });

    it("says when a Design employee starts and stops working in Execution too", () => {
        const both = (isHybrid: boolean) => say(event("employee_hybrid_changed", { project: null, client: null, subjectType: "user", subjectId: 9, payload: { isHybrid } }));
        expect(both(true)).toBe("let Yara Mansour work in Execution too");
        expect(both(false)).toBe("set Yara Mansour to work in Design only");
    });

    it("words a client portal publish with what it changed, when the event says", () => {
        const published = (payload: Record<string, unknown> | null) => feedWords(event("portal_published", { payload }), names);
        expect(published({ added: 2, updated: 1, removed: 1 })).toEqual({ icon: "send", text: "published the client portal of Beit Misk show apartment (2 new, 1 updated, 1 removed)" });
        // what didn't change isn't listed
        expect(published({ added: 0, updated: 3, removed: 0 }).text).toBe("published the client portal of Beit Misk show apartment (3 updated)");
        expect(published({ added: 0, updated: 0, removed: 0 }).text).toBe("published the client portal of Beit Misk show apartment");
        expect(published(null).text).toBe("published the client portal of Beit Misk show apartment");
    });

    it("words an exchange rate set by someone, and one the daily feed added with nobody behind it", () => {
        const rate = (extra: Partial<FeedEvent>) => say(event("exchange_rate_set", { group: "billing", project: null, client: null, subjectType: "exchange_rate", subjectId: 7, ...extra }));
        expect(rate({ amount: 89500, payload: { currency: "LBP", effectiveFrom: "2026-09-30" } })).toBe("set the LBP rate to 89,500 per USD");
        expect(rate({ payload: { currency: "LBP", effectiveFrom: "2026-09-30" } })).toBe("set the LBP rate");
        const fed = { actor: null, payload: { currency: "LBP", effectiveFrom: "2026-09-30", automatic: true, source: "exchangerate-api" } };
        expect(rate({ ...fed, amount: 89700 })).toBe("The LBP rate was set automatically to 89,700 per USD");
        expect(rate(fed)).toBe("The LBP rate was set automatically");
    });

    it("says something for a kind it doesn't know", () => {
        expect(feedWords(event("something_new"), names)).toEqual({ icon: "info", text: "something new" });
    });
});
