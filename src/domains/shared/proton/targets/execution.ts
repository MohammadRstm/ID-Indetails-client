import { P } from "@/app/permissions/codes";
import { notYet, onRecord, type AreaTargets } from "./kit";

/** Execution's own windows and records: a site's expenses, labour, staff, BOQs and VOs, and its pocket money. */
export const EXECUTION_TARGETS = {
    surfaces: {
        new_site_expense: notYet,
        labour_week: notYet,
        site_staff: notYet,
        new_boq_draft: notYet,
        new_client_boq: notYet,
        new_site_vo: notYet,
        send_boq: notYet,
        // moving a site's money to the pocket, from its Financials
        to_pocket: (a) => onRecord(a, "projects", "money=to-pocket", a.domain === "execution" && a.p.has(P.FINANCIAL_VIEW)),
    },
    records: {
        boq: notYet,
    },
} satisfies AreaTargets;
