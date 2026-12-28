import type { CompanyOverview } from "../companyApi";

/** One kind of company expense: its line under Expenses, and its shorter name on the chart. */
export type ExpensePart = { key: string; label: string; short: string; value: number };

/** What the company's expenses are made of, each as the API gives it. The rarer kinds are listed once there is some. */
export function expenseParts(t: CompanyOverview): ExpensePart[] {
    const usual: ExpensePart[] = [
        { key: "overhead", label: "Recurring company expenses", short: "Recurring", value: t.overhead },
        { key: "oneOff", label: "One-off expenses", short: "One-off", value: t.oneOffExpenses },
        { key: "fixed", label: "Fixed salaries", short: "Fixed salaries", value: t.fixedSalaries },
        { key: "leave", label: "Paid leave", short: "Paid leave", value: t.paidLeave },
        { key: "premium", label: "Overtime premium", short: "Overtime", value: t.overtimePremium },
    ];
    const rarer: ExpensePart[] = [
        { key: "writeOffs", label: "Advances written off", short: "Written off", value: t.advanceWriteOffs ?? 0 },
        { key: "ads", label: "Advertising", short: "Advertising", value: t.advertising ?? 0 },
        { key: "aiMedia", label: "AI media (Higgsfield)", short: "AI media", value: t.aiMedia ?? 0 },
    ];
    return [...usual, ...rarer.filter((p) => p.value > 0)];
}

/** Expenses in a currency with no rate on their day, left out of the totals: one list per kind of expense. */
export function unconvertedExpenses(t: CompanyOverview) {
    return [
        t.unconvertedOverhead, t.unconvertedOneOffExpenses, t.unconvertedFixedSalaries, t.unconvertedPaidLeave,
        t.unconvertedOvertimePremium, t.unconvertedAdvanceWriteOffs ?? [], t.unconvertedAdvertising ?? [],
    ].filter((list) => list.length > 0).map((list) => list.map((u) => ({ currency: u.currency, amount: u.total })));
}
