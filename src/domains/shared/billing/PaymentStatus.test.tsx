import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PaymentBadge } from "./PaymentStatus";

describe("A project's payment badge", () => {
    it.each([
        ["still owed", { revenue: 20000, owed: 12000, paidAhead: 0 }, "Owes $12,000"],
        ["paid in full", { revenue: 20000, owed: 0, paidAhead: 0 }, "Paid in full"],
        ["short by cents only", { revenue: 20000, owed: 0.4, paidAhead: 0 }, "Paid in full"],
        ["paid ahead", { revenue: 20000, owed: 0, paidAhead: 1000 }, "Paid ahead $1,000"],
        ["not priced", { revenue: 0, owed: 0, paidAhead: 0 }, "No price yet"],
    ])("%s", (_, payment, text) => {
        render(<PaymentBadge {...payment} />);
        expect(screen.getByText(text)).toBeInTheDocument();
    });

    it("is red once an invoice is overdue", () => {
        render(<PaymentBadge revenue={20000} owed={12000} paidAhead={0} overdue={500} />);
        expect(screen.getByText("Owes $12,000")).toHaveClass("pill-neg");
    });
});
