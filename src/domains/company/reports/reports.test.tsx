import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P } from "@/app/permissions/codes";
import { companyHandlers } from "@/test/fixtures/company";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

const rana = personas.superAdmin;

const month = (m: string, revenue: number, netProfit: number) => ({
    month: `${m}-01`, revenue, labour: 0, expenses: 0, materials: 0, groundLabour: 0, overhead: 0, oneOffExpenses: 0, fixedSalaries: 0,
    paidLeave: 0, overtimePremium: 0, advanceWriteOffs: 0, profitBeforeOverhead: netProfit, profitAfterOverhead: netProfit, netProfit,
});

const handlers = (asked: string[]) => [
    http.get("/api/company/overview/monthly", () => HttpResponse.json([month("2026-10", 1_397_386, 447_347), month("2026-11", 1_306_221, 422_975), month("2026-12", 0, -50_061)])),
    http.get("/api/company/reports/:kind", ({ request, params }) => {
        const query = new URL(request.url).searchParams;
        asked.push(params.kind === "annual" ? `year ${query.get("year")}` : query.get("month")!);
        return new HttpResponse(new Blob(["%PDF-1.7"], { type: "application/pdf" }), {
            headers: { "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=monthly-report.pdf" },
        });
    }),
    ...companyHandlers,
];

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // Tuesday 8 December 2026 in Beirut
    vi.setSystemTime(new Date("2026-12-08T10:00:00Z"));
    URL.createObjectURL = vi.fn(() => "blob:report");
    URL.revokeObjectURL = vi.fn();
});
afterEach(() => vi.useRealTimers());

describe("Reports", () => {
    it("lists the year's months with their figures and shows the last closed month's report", async () => {
        const asked: string[] = [];
        renderApp("/company/reports", rana, ...handlers(asked));
        const list = await screen.findByRole("list", { name: "Months" });
        const november = await within(list).findByRole("button", { name: /November/ });
        expect(november).toHaveAttribute("aria-current", "true");
        expect(november).toHaveTextContent("$1.31M revenue");
        expect(within(list).getByRole("button", { name: /December/ })).toHaveTextContent("in progress");
        expect(await screen.findByTitle("November 2026 report")).toHaveAttribute("src", "blob:report");
        await waitFor(() => expect(asked).toEqual(["2026-11-01"]));
    });

    it("shows another month's report when it is chosen, and offers Print and Download", async () => {
        const asked: string[] = [];
        renderApp("/company/reports", rana, ...handlers(asked));
        await userEvent.click(await screen.findByRole("button", { name: /October/ }));
        await waitFor(() => expect(asked).toContain("2026-10-01"));
        expect(screen.getByRole("button", { name: "Print" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Download" })).toBeInTheDocument();
    });

    it("switches to the annual reports, this year to date first, and shows a past year's", async () => {
        const asked: string[] = [];
        renderApp("/company/reports", rana, ...handlers(asked));
        await userEvent.click(await screen.findByRole("tab", { name: "Annual" }));
        const years = await screen.findByRole("list", { name: "Years" });
        const current = within(years).getByRole("button", { name: /2026/ });
        expect(current).toHaveAttribute("aria-current", "true");
        expect(current).toHaveTextContent("to date");
        expect(await screen.findByTitle("2026 to date report")).toBeInTheDocument();
        await userEvent.click(within(years).getByRole("button", { name: /2025/ }));
        expect(await screen.findByTitle("2025 report")).toBeInTheDocument();
        await waitFor(() => expect(asked).toEqual(expect.arrayContaining(["year 2026", "year 2025"])));
    });

    it("isn't in the company area for someone who doesn't see the money", async () => {
        renderApp("/company/overview", withPermissions(rana, { revoke: [P.FINANCIAL_VIEW] }), ...companyHandlers);
        await screen.findByText("Company overview");
        expect(screen.queryByRole("link", { name: "Reports" })).toBeNull();
    });
});
