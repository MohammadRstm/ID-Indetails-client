import { notYet, type AreaTargets } from "./kit";

/** The company area's windows and records: invoices, payments, blocked changes, expenses, support staff, advances, time off, holidays, schedules. */
export const COMPANY_TARGETS = {
    surfaces: {
        edit_invoice: notYet,
        add_support_staff: notYet,
        record_staff_time_off: notYet,
        give_salary_advance: notYet,
        add_company_one_off_expense: notYet,
    },
    records: {
        invoice: notYet,
        payment: notYet,
        blocked_change: notYet,
        company_expense: notYet,
        company_one_off_expense: notYet,
        time_off_request: notYet,
        holiday: notYet,
        schedule: notYet,
    },
} satisfies AreaTargets;
