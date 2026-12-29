import { Badge } from "@/shared/components/Data/Pills";
import { money } from "@/shared/format/money";
import { isOwed } from "./owed";

/** What a client agreed to pay and what is left of it, as the API works it out: price with TVA less everything received. */
type Payment = { revenue: number; owed: number; paidAhead: number; overdue?: number };

/** Whether a project is still owed money or paid in full, in one badge. */
export function PaymentBadge({ revenue, owed, paidAhead, overdue = 0 }: Payment) {
    if (isOwed(owed)) return <Badge icon="clock" className={isOwed(overdue) ? "pill-neg" : "pill-low"}>Owes {money.exact(owed)}</Badge>;
    if (isOwed(paidAhead)) return <Badge icon="checkCircle" className="inv-paid">Paid ahead {money.exact(paidAhead)}</Badge>;
    if (!isOwed(revenue)) return <span className="muted">No price yet</span>;
    return <Badge icon="checkCircle" className="inv-paid">Paid in full</Badge>;
}
