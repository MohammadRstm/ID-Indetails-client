import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P } from "@/app/permissions/codes";
import { money } from "@/shared/format/money";
import { company, companyHandlers } from "@/test/fixtures/company";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

const rana = personas.superAdmin;
const o = company.overview;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-30T09:00:00Z"));
});
afterEach(() => vi.useRealTimers());

/** The lines under Expenses: the chart names the same expenses on its bars. */
const expenseLines = () => document.getElementById("co-expenses-lines") as HTMLElement;

describe("the Company overview", () => {
    it("leads with the net profit and how much of the expenses the businesses' profit covers", async () => {
        renderApp("/company/overview", rana, ...companyHandlers);
        const banner = await screen.findByRole("region", { name: "Company net profit" });
        expect(await within(banner).findByText(money.fmt(o.netProfit))).toBeInTheDocument();
        expect(banner).toHaveTextContent("Design and Execution earned more than the company spent.");
        expect(banner).toHaveTextContent("Profit covers all the expenses");
        expect(banner).toHaveTextContent(`${money.fmt(o.grossProfit)} combined profit`);
        expect(banner).toHaveTextContent(`${money.fmt(o.expenses)} expenses`);
    });

    it("says how far the profit goes when the company spent more than the businesses earned", async () => {
        const short = { ...o, grossProfit: 30584.3, expenses: 65204.52, netProfit: -34620.22, expenseCoverage: 0.4691 };
        renderApp("/company/overview", rana, http.get("/api/company/overview", () => HttpResponse.json(short)), ...companyHandlers);
        const banner = await screen.findByRole("region", { name: "Company net profit" });
        expect(await within(banner).findByText("Profit covers 46.9% of expenses")).toBeInTheDocument();
        expect(banner).toHaveTextContent(money.fmt(-34620.22));
        expect(banner).toHaveTextContent("Design and Execution earned less than the company spent.");
    });

    it("draws only the expenses while nothing was earned, and nothing at all while nothing moved", async () => {
        const quiet = { ...o, domains: o.domains.map((d) => ({ ...d, revenue: 0, cost: 0, profit: 0, margin: null })), revenue: 0, cost: 0, grossProfit: 0, netProfit: -o.expenses, expenseCoverage: 0 };
        const first = renderApp("/company/overview", rana, http.get("/api/company/overview", () => HttpResponse.json(quiet)), ...companyHandlers);
        expect(await screen.findByText("Profit covers none of the expenses")).toBeInTheDocument();
        expect(screen.getByRole("img", { name: /^Profit waterfall: / }).getAttribute("aria-label")).toBe(
            `Profit waterfall: One-off ${money.fmt(-o.oneOffExpenses)}, Fixed salaries ${money.fmt(-o.fixedSalaries)}, Net profit ${money.fmt(-o.expenses)}`);
        first.unmount();

        const empty = { ...quiet, oneOffExpenses: 0, fixedSalaries: 0, expenses: 0, netProfit: 0, expenseCoverage: null };
        renderApp("/company/overview", rana, http.get("/api/company/overview", () => HttpResponse.json(empty)), ...companyHandlers);
        expect(await screen.findByText("No company expenses in this period")).toBeInTheDocument();
        expect(screen.getByText("No profit and no expenses to show for this period.")).toBeInTheDocument();
        expect(screen.queryByRole("img", { name: /^Profit waterfall: / })).toBeNull();
    });

    it("draws each business's profit, or its loss, then what the expenses took and what is left", async () => {
        renderApp("/company/overview", rana, ...companyHandlers);
        const [design, execution] = o.domains;
        expect((await screen.findByRole("img", { name: /^Profit waterfall: / })).getAttribute("aria-label")).toBe(
            `Profit waterfall: Design ${money.fmt(design.profit)}, Execution ${money.fmt(execution.profit)}, One-off ${money.fmt(-o.oneOffExpenses)}, `
            + `Fixed salaries ${money.fmt(-o.fixedSalaries)}, Net profit ${money.fmt(o.netProfit)}`);
        const card = screen.getByText("Construction and site delivery", { exact: false }).closest(".panel") as HTMLElement;
        expect(card.querySelector(".co-biz-profit")).toHaveTextContent(money.fmt(execution.profit));
    });

    it("lists what the expenses are made of, and both businesses' totals", async () => {
        renderApp("/company/overview", rana, ...companyHandlers);
        const keeps = (await screen.findByText("Where the money went")).closest(".panel") as HTMLElement;
        await within(keeps).findByText("Expenses");
        // everything that comes off the profit is one Expenses row, folded away until it is opened
        expect(within(keeps).getByText("Expenses").closest(".co-line")).toHaveTextContent(money.fmt(o.expenses));
        const toggle = within(keeps).getByRole("button", { name: "Show what the expenses are made of" });
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(within(expenseLines()).getByText("Fixed salaries").closest("#co-expenses-lines")).toHaveAttribute("hidden");
        await userEvent.click(toggle);
        expect(within(keeps).getByRole("button", { name: "Hide what the expenses are made of" })).toHaveAttribute("aria-expanded", "true");
        expect(within(expenseLines()).getByText("Fixed salaries").closest("#co-expenses-lines")).not.toHaveAttribute("hidden");
        expect(within(expenseLines()).getByText("Recurring company expenses").closest(".co-line")).toHaveTextContent(money.fmt(o.overhead));
        // a cost paid once is counted in full, on the day it was spent
        expect(within(expenseLines()).getByText("One-off expenses").closest(".co-line")).toHaveTextContent(money.fmt(o.oneOffExpenses));
        // everyone who logs no hours is on a fixed salary, so their pay comes off here, under the company's expenses
        expect(within(expenseLines()).getByText("Fixed salaries").closest(".co-line")).toHaveTextContent(money.fmt(o.fixedSalaries));
        // and so does what Design staff were paid for paid time off
        expect(within(expenseLines()).getByText("Paid leave").closest(".co-line")).toHaveTextContent(money.fmt(o.paidLeave));
        // and the overtime premium past a salary's threshold, which projects carry at the hourly rate only
        expect(within(expenseLines()).getByText("Overtime premium").closest(".co-line")).toHaveTextContent(money.fmt(o.overtimePremium));
        // no advance was written off and no ad spent, so there is no line for either
        expect(within(expenseLines()).queryByText("Advances written off")).toBeNull();
        expect(within(expenseLines()).queryByText("Advertising")).toBeNull();
        const across = screen.getByRole("group", { name: "Key figures" });
        expect(within(across).getByText("Revenue").closest(".panel")).toHaveTextContent(`${money.fmt(o.revenue)}${o.projectsWithActivity} projects with activity, ${o.clientsServed} clients served`);
        expect(within(across).getByText("Project cost").closest(".panel")).toHaveTextContent(money.fmt(o.cost));
        expect(within(across).getByText("Invoiced").closest(".panel")).toHaveTextContent(`${money.fmt(o.invoiced)}${money.fmt(o.collected)} collected`);
        expect(within(across).getByText("Outstanding today").closest(".panel")).toHaveTextContent(money.fmt(o.outstanding));
        expect(screen.getAllByRole("button", { name: "Manage" })).toHaveLength(2);
    });

    it("lists the advances written off under the expenses, with what stayed in another currency, once there are some", async () => {
        const written = { ...o, advanceWriteOffs: 75, unconvertedAdvanceWriteOffs: [{ currency: "LBP", total: 9_000_000 }] };
        renderApp("/company/overview", rana, http.get("/api/company/overview", () => HttpResponse.json(written)), ...companyHandlers);
        const keeps = (await screen.findByText("Where the money went")).closest(".panel") as HTMLElement;
        await userEvent.click(await within(keeps).findByRole("button", { name: "Show what the expenses are made of" }));
        expect(within(expenseLines()).getByText("Advances written off").closest(".co-line")).toHaveTextContent(money.fmt(75));
        expect(within(keeps).getByText(`+ ${money.short(9_000_000, "LBP")}`)).toBeInTheDocument();
    });

    it("lists what the ads spent under the expenses, with what stayed in another currency, once there is some", async () => {
        const advertised = { ...o, advertising: 320.5, unconvertedAdvertising: [{ currency: "LBP", total: 4_500_000 }] };
        renderApp("/company/overview", rana, http.get("/api/company/overview", () => HttpResponse.json(advertised)), ...companyHandlers);
        const keeps = (await screen.findByText("Where the money went")).closest(".panel") as HTMLElement;
        await userEvent.click(await within(keeps).findByRole("button", { name: "Show what the expenses are made of" }));
        expect(within(expenseLines()).getByText("Advertising").closest(".co-line")).toHaveTextContent(money.fmt(320.5));
        expect(within(keeps).getByText(`+ ${money.short(4_500_000, "LBP")}`)).toBeInTheDocument();
        expect(keeps).toHaveTextContent("Advertising is what the company's Facebook and Instagram ads spent");
    });

    it("leaves AI media out of the expenses while Higgsfield charged nothing", async () => {
        renderApp("/company/overview", rana, ...companyHandlers);
        const keeps = (await screen.findByText("Where the money went")).closest(".panel") as HTMLElement;
        await userEvent.click(await within(keeps).findByRole("button", { name: "Show what the expenses are made of" }));
        expect(within(expenseLines()).queryByText("AI media (Higgsfield)")).not.toBeInTheDocument();
    });

    it("shows AI media under the expenses when Higgsfield charged something", async () => {
        const made = { ...o, aiMedia: 12.4 };
        renderApp("/company/overview", rana, http.get("/api/company/overview", () => HttpResponse.json(made)), ...companyHandlers);
        const keeps = (await screen.findByText("Where the money went")).closest(".panel") as HTMLElement;
        await userEvent.click(await within(keeps).findByRole("button", { name: "Show what the expenses are made of" }));
        expect(within(expenseLines()).getByText("AI media (Higgsfield)").closest(".co-line")).toHaveTextContent(money.fmt(12.4));
        expect(keeps).toHaveTextContent("AI media is what Higgsfield charged");
    });

    it("folds the expenses away again each time the page opens", async () => {
        const first = renderApp("/company/overview", rana, ...companyHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "Show what the expenses are made of" }));
        expect(screen.getByRole("button", { name: "Hide what the expenses are made of" })).toBeInTheDocument();
        first.unmount();
        renderApp("/company/overview", rana, ...companyHandlers);
        expect(await screen.findByRole("button", { name: "Show what the expenses are made of" })).toHaveAttribute("aria-expanded", "false");
    });

    it("measures the window picked", async () => {
        const asked: string[] = [];
        renderApp("/company/overview", rana,
            http.get("/api/company/overview", ({ request }) => { const q = new URL(request.url).searchParams; asked.push(`${q.get("from")}..${q.get("to")}`); return HttpResponse.json(o); }),
            ...companyHandlers);
        await screen.findByText("Profit covers all the expenses");
        expect(asked[0]).toBe("2026-09-01..2026-09-30");
        await userEvent.click(screen.getByRole("tab", { name: "This quarter" }));
        await waitFor(() => expect(asked.at(-1)).toBe("2026-07-01..2026-09-30"));
        expect(screen.getAllByText("Q3 2026 to date").length).toBeGreaterThan(0);
        await userEvent.click(screen.getByLabelText("Year"));
        await userEvent.click(screen.getByRole("option", { name: "2025" }));
        await waitFor(() => expect(asked.at(-1)).toBe("2025-01-01..2025-12-31"));
    });

    it("is out of reach without company:view", async () => {
        const asked: string[] = [];
        renderApp("/company/overview", personas.designAdmin,
            http.get("/api/company/overview", () => { asked.push("overview"); return HttpResponse.json(o); }),
            ...companyHandlers);
        expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
        expect(screen.queryByText("Company net profit")).not.toBeInTheDocument();
        expect(asked).toEqual([]);
    });
});

describe("Company expenses", () => {
    it("list every recurring line with this month's totals by group", async () => {
        renderApp("/company/overhead", rana, ...companyHandlers);
        await waitFor(() => {
            const perMonth = screen.getByText("Company expenses per month", { selector: ".kpi-label" }).closest(".kpi") as HTMLElement;
            expect(perMonth).toHaveTextContent(money.fmt(2310));
            expect(perMonth).toHaveTextContent("2 recurring lines");
        });
        const table = screen.getByText("Recurring monthly expenses").closest(".panel") as HTMLElement;
        const rows = within(table).getAllByRole("row").slice(1).map((r) => r.querySelector("b")?.textContent);
        expect(rows).toEqual(["Office rent", "AWS", "Figma"]);
        expect(within(table).getByText("Cancelled Sep 30")).toBeInTheDocument();
    });

    it("are added, with their category and currency", async () => {
        const added: unknown[] = [];
        renderApp("/company/overhead", rana,
            http.post("/api/company/overhead", async ({ request }) => { added.push(await request.json()); return HttpResponse.json(company.overhead.lines[0], { status: 201 }); }),
            ...companyHandlers);
        await userEvent.click((await screen.findAllByRole("button", { name: "Add expense" }))[0]);
        await userEvent.click(screen.getByRole("button", { name: "Recurring monthly expense" }));
        const dialog = await screen.findByRole("dialog", { name: "Add recurring expense" });
        await userEvent.type(within(dialog).getByLabelText("Name"), "Office cleaning");
        await userEvent.type(within(dialog).getByLabelText("Monthly cost"), "87.5");
        // the category has to be chosen
        await userEvent.click(within(dialog).getByRole("button", { name: "Add expense" }));
        expect(within(dialog).getByText("Choose the category.")).toBeInTheDocument();
        expect(added).toEqual([]);
        await userEvent.click(within(dialog).getByLabelText("Group"));
        await userEvent.click(screen.getByRole("option", { name: "Rent & utilities" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Add expense" }));
        await waitFor(() => expect(added).toEqual([{ name: "Office cleaning", amount: 87.5, currency: "USD", groupId: 3 }]));
    });

    it("are added as a one-off, dated this month, with live errors beside each field", async () => {
        const added: unknown[] = [];
        renderApp("/company/overhead", rana,
            http.post("/api/company/overhead/one-offs", async ({ request }) => { added.push(await request.json()); return HttpResponse.json(company.oneOffs.items[0], { status: 201 }); }),
            ...companyHandlers);
        await userEvent.click((await screen.findAllByRole("button", { name: "Add expense" }))[0]);
        await userEvent.click(screen.getByRole("button", { name: "One-off expense" }));
        const dialog = await screen.findByRole("dialog", { name: "Add one-off expense" });
        // nothing is sent while something is missing, and each field says what
        await userEvent.click(within(dialog).getByRole("button", { name: "Add expense" }));
        expect(within(dialog).getByText("Name the expense.")).toBeInTheDocument();
        expect(within(dialog).getByText("Enter what it cost.")).toBeInTheDocument();
        expect(within(dialog).getByText("Choose the category.")).toBeInTheDocument();
        expect(added).toEqual([]);
        // and the errors go as they are put right
        await userEvent.type(within(dialog).getByLabelText("Name"), "Refrigerator");
        expect(within(dialog).queryByText("Name the expense.")).toBeNull();
        await userEvent.type(within(dialog).getByLabelText("Amount"), "450");
        expect(within(dialog).queryByText("Enter what it cost.")).toBeNull();
        await userEvent.click(within(dialog).getByLabelText("Category"));
        await userEvent.click(screen.getByRole("option", { name: "Office supplies" }));
        expect(within(dialog).queryByText("Choose the category.")).toBeNull();
        await userEvent.click(within(dialog).getByRole("button", { name: "Add expense" }));
        // the day is today, the last day a one-off can be dated
        await waitFor(() => expect(added).toEqual([{ name: "Refrigerator", groupId: 8, currency: "USD", amount: 450, spentOn: "2026-09-30" }]));
    });

    it("show the server's reason when a one-off is refused", async () => {
        renderApp("/company/overhead", rana,
            http.post("/api/company/overhead/one-offs", () => HttpResponse.json({ code: "one_off_outside_this_month", message: "A one-off expense is dated this month, up to today." }, { status: 400 })),
            ...companyHandlers);
        await userEvent.click((await screen.findAllByRole("button", { name: "Add expense" }))[0]);
        await userEvent.click(screen.getByRole("button", { name: "One-off expense" }));
        const dialog = await screen.findByRole("dialog", { name: "Add one-off expense" });
        await userEvent.type(within(dialog).getByLabelText("Name"), "Repair");
        await userEvent.type(within(dialog).getByLabelText("Amount"), "20");
        await userEvent.click(within(dialog).getByLabelText("Category"));
        await userEvent.click(screen.getByRole("option", { name: "Office supplies" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Add expense" }));
        expect(await within(dialog).findByText("A one-off expense is dated this month, up to today.")).toBeInTheDocument();
    });

    it("open the one-off form from ?add=one-off", async () => {
        renderApp("/company/overhead?add=one-off", rana, ...companyHandlers);
        expect(await screen.findByRole("dialog", { name: "Add one-off expense" })).toBeInTheDocument();
        expect(screen.queryByRole("dialog", { name: "Add recurring expense" })).toBeNull();
    });

    it("open the one-off ?oneoff= names, in the month it was spent", async () => {
        renderApp("/company/overhead?oneoff=5", rana,
            http.get("/api/company/overhead/one-offs", ({ request }) => HttpResponse.json(new URL(request.url).searchParams.get("month") === "2026-08" ? { ...company.closedOneOffs, items: company.closedOneOffs.items.map((i) => ({ ...i, canEdit: true })) } : company.oneOffs)),
            ...companyHandlers);
        expect(await screen.findByRole("dialog", { name: "Edit one-off expense" })).toBeInTheDocument();
        expect(screen.getByLabelText("Name")).toHaveValue("Water cooler");
    });

    it("list the month's one-offs, newest day first, and let this month's be changed or removed", async () => {
        const changed: unknown[] = [];
        const removed: string[] = [];
        const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
        renderApp("/company/overhead", rana,
            http.put("/api/company/overhead/one-offs/:id", async ({ params, request }) => { changed.push([params.id, await request.json()]); return HttpResponse.json(company.oneOffs.items[0]); }),
            http.delete("/api/company/overhead/one-offs/:id", ({ params }) => { removed.push(String(params.id)); return new HttpResponse(null, { status: 204 }); }),
            ...companyHandlers);
        const panel = (await screen.findByText("One-off expenses", { selector: ".panel-title" })).closest(".panel") as HTMLElement;
        await within(panel).findByText("Refrigerator");
        expect(within(panel).getAllByRole("row").slice(1).map((r) => r.querySelector("b")?.textContent)).toEqual(["Refrigerator", "Printer repair"]);
        expect(within(panel).getByText("Office supplies")).toBeInTheDocument();
        expect(panel.querySelector(".panel-foot")).toHaveTextContent(money.fmt(570));
        // this month's tile adds them up too
        expect(screen.getByText("One-off this month", { selector: ".kpi-label" }).closest(".kpi")).toHaveTextContent(money.fmt(570));

        await userEvent.click(within(panel).getByRole("button", { name: "Printer repair actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Edit" }));
        const dialog = await screen.findByRole("dialog", { name: "Edit one-off expense" });
        const amount = within(dialog).getByLabelText("Amount");
        await userEvent.clear(amount);
        await userEvent.type(amount, "135");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(changed).toEqual([["6", { name: "Printer repair", groupId: 9, currency: "USD", amount: 135, spentOn: "2026-09-12" }]]));

        await userEvent.click(within(panel).getByRole("button", { name: "Refrigerator actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Remove" }));
        expect(confirm).toHaveBeenCalled();
        await waitFor(() => expect(removed).toEqual(["7"]));
        confirm.mockRestore();
    });

    it("keep a one-off when its removal isn't confirmed", async () => {
        const removed: string[] = [];
        const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
        renderApp("/company/overhead", rana,
            http.delete("/api/company/overhead/one-offs/:id", ({ params }) => { removed.push(String(params.id)); return new HttpResponse(null, { status: 204 }); }),
            ...companyHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "Refrigerator actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Remove" }));
        expect(confirm).toHaveBeenCalled();
        expect(removed).toEqual([]);
        confirm.mockRestore();
    });

    it("step through the months of one-offs, a closed month read-only and no month in the future", async () => {
        const asked: string[] = [];
        renderApp("/company/overhead", rana,
            http.get("/api/company/overhead/one-offs", ({ request }) => {
                const month = new URL(request.url).searchParams.get("month") ?? "";
                asked.push(month);
                return HttpResponse.json(month === "2026-08" ? company.closedOneOffs : company.oneOffs);
            }),
            ...companyHandlers);
        const panel = (await screen.findByText("One-off expenses", { selector: ".panel-title" })).closest(".panel") as HTMLElement;
        await within(panel).findByText("Refrigerator");
        expect(within(panel).getByRole("button", { name: "Next month" })).toBeDisabled();
        await userEvent.click(within(panel).getByRole("button", { name: "Previous month" }));
        expect(await within(panel).findByText("Water cooler")).toBeInTheDocument();
        expect(within(panel).getByText("August 2026")).toBeInTheDocument();
        expect(asked).toContain("2026-08");
        // nothing to change in a month that has closed, and the panel says why
        expect(within(panel).queryByRole("button", { name: "Water cooler actions" })).toBeNull();
        expect(within(panel).getByText("This month has closed, so its one-off expenses can't be changed.")).toBeInTheDocument();
        await userEvent.click(within(panel).getByRole("button", { name: "Next month" }));
        expect(await within(panel).findByText("Refrigerator")).toBeInTheDocument();
    });

    it("say so when a month has no one-offs", async () => {
        renderApp("/company/overhead", rana,
            http.get("/api/company/overhead/one-offs", () => HttpResponse.json({ month: "2026-09-01", isOpen: true, items: [], totals: [] })),
            ...companyHandlers);
        expect(await screen.findByText("No one-off expenses in September 2026.")).toBeInTheDocument();
    });

    it("show this month's biggest categories, and let a super admin manage the categories", async () => {
        const calls: string[] = [];
        renderApp("/company/overhead", rana,
            http.post("/api/company/overhead/groups", async ({ request }) => {
                const { name } = await request.json() as { name: string };
                calls.push(`add ${name}`);
                return HttpResponse.json({ id: 15, name, lines: 0 }, { status: 201 });
            }),
            http.put("/api/company/overhead/groups/:id", async ({ params, request }) => {
                const { name } = await request.json() as { name: string };
                calls.push(`rename ${params.id} ${name}`);
                return HttpResponse.json({ id: Number(params.id), name, lines: 0 });
            }),
            http.delete("/api/company/overhead/groups/:id", ({ params }) => { calls.push(`remove ${params.id}`); return new HttpResponse(null, { status: 204 }); }),
            ...companyHandlers);
        // the two biggest categories this month have a tile each
        const strip = (await screen.findByText("Operating costs", { selector: ".kpi-label" })).closest(".kpis") as HTMLElement;
        expect(within(strip).getByText("Software & services", { selector: ".kpi-label" })).toBeInTheDocument();
        expect(within(screen.getByText("Recurring monthly expenses").closest(".panel") as HTMLElement).getAllByText("Software & services")).toHaveLength(2);

        await userEvent.click(screen.getByRole("button", { name: "Categories" }));
        const dialog = await screen.findByRole("dialog", { name: "Expense categories" });
        expect(await within(dialog).findByText("Other")).toBeInTheDocument();
        // one in use stays; an unused one goes
        expect(within(dialog).getByRole("button", { name: "Remove Software & services" })).toBeDisabled();
        await userEvent.click(within(dialog).getByRole("button", { name: "Remove Insurance" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Rename Bank fees" }));
        const rename = within(dialog).getByLabelText("New name for Bank fees");
        await userEvent.clear(rename);
        await userEvent.type(rename, "Bank charges{Enter}");
        await userEvent.type(within(dialog).getByLabelText("New category"), "Cleaning");
        await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
        await waitFor(() => expect(calls).toEqual(["remove 7", "rename 11 Bank charges", "add Cleaning"]));
    });

    it("keep managing the categories to overhead_category:manage, which overhead:manage doesn't include", async () => {
        renderApp("/company/overhead", withPermissions(personas.designAdmin, { grant: [P.OVERHEAD_MANAGE, P.COMPANY_VIEW] }), ...companyHandlers);
        expect(await screen.findByText("Recurring monthly expenses")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Categories" })).not.toBeInTheDocument();
    });

    it("let someone given overhead_category:manage sort the expenses into categories", async () => {
        renderApp("/company/overhead", withPermissions(personas.designAdmin, { grant: [P.COMPANY_VIEW, P.OVERHEAD_CATEGORY_MANAGE] }), ...companyHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "Categories" }));
        expect(await screen.findByRole("dialog", { name: "Expense categories" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add expense" })).not.toBeInTheDocument();
    });

    it("change their amount from a month, and their name on its own", async () => {
        const amounts: unknown[] = [];
        const details: unknown[] = [];
        renderApp("/company/overhead", rana,
            http.post("/api/company/overhead/:id/amounts", async ({ request }) => { amounts.push(await request.json()); return HttpResponse.json(company.overhead.lines[0]); }),
            http.put("/api/company/overhead/:id", async ({ request }) => { details.push(await request.json()); return HttpResponse.json(company.overhead.lines[0]); }),
            ...companyHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "AWS actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Edit" }));
        const dialog = await screen.findByRole("dialog", { name: "Edit recurring expense" });
        const cost = within(dialog).getByLabelText("Monthly cost");
        await userEvent.clear(cost);
        await userEvent.type(cost, "460");
        expect(within(dialog).getByLabelText("Applies from")).toHaveTextContent("September 2026");
        await userEvent.click(within(dialog).getByLabelText("Applies from"));
        await userEvent.click(screen.getByRole("option", { name: "October 2026" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(amounts).toEqual([{ amount: 460, fromMonth: "2026-10-01" }]));
        expect(details).toEqual([]);
    });

    it("are cancelled, and a cancelled one taken back until its month ends", async () => {
        const calls: string[] = [];
        renderApp("/company/overhead", rana,
            http.post("/api/company/overhead/:id/:action", ({ params }) => { calls.push(`${params.id}:${params.action}`); return new HttpResponse(null, { status: 204 }); }),
            ...companyHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "AWS actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Cancel subscription" }));
        await userEvent.click(screen.getByRole("button", { name: "Figma actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Reactivate" }));
        await waitFor(() => expect(calls).toEqual(["1:cancel", "3:resume"]));
    });

    it("can't be reactivated once another line carries them on, as after a change of currency", async () => {
        const moved = {
            ...company.overhead,
            lines: [...company.overhead.lines, { ...company.overhead.lines[2], id: 4, currency: "LBP", isCancelled: false, endedOn: null, startedOn: "2026-10-01" }],
        };
        renderApp("/company/overhead", rana, http.get("/api/company/overhead", () => HttpResponse.json(moved)), ...companyHandlers);
        const menus = await screen.findAllByRole("button", { name: "Figma actions" });
        expect(menus).toHaveLength(2);
        for (const menu of menus) {
            await userEvent.click(menu);
            expect(screen.queryByRole("button", { name: "Reactivate" })).toBeNull();
            await userEvent.keyboard("{Escape}");
        }
    });

    it("say so when cancelling removed a line that hadn't started", async () => {
        renderApp("/company/overhead", rana,
            http.post("/api/company/overhead/:id/cancel", () => new HttpResponse(null, { status: 204 })),
            ...companyHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "AWS actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Cancel subscription" }));
        expect(await screen.findByText("AWS removed")).toBeInTheDocument();
        expect(screen.getByText("It hadn't started yet, so it was never charged.")).toBeInTheDocument();
    });

    it("chart what they do to each month a year at a time, this year first", async () => {
        const years: string[] = [];
        renderApp("/company/overhead", rana,
            http.get("/api/company/overview/monthly", ({ request }) => {
                const year = new URL(request.url).searchParams.get("year");
                if (year) years.push(year);
                return HttpResponse.json(company.months.filter((m) => !year || m.month.startsWith(year)));
            }),
            ...companyHandlers);
        expect(await screen.findByText("What company expenses do to each month · 2026")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Next year" })).toBeDisabled();
        await userEvent.click(screen.getByRole("button", { name: "Previous year" }));
        expect(await screen.findByText("What company expenses do to each month · 2025")).toBeInTheDocument();
        await waitFor(() => expect(years).toEqual(["2026", "2025"]));
        // the table lists that year's months only
        await userEvent.click(within(screen.getByText(/· 2025$/).closest(".panel") as HTMLElement).getByRole("button", { name: "Table" }));
        expect(await screen.findByText("September 2025")).toBeInTheDocument();
        expect(screen.getByRole("columnheader", { name: "One-off expenses" })).toBeInTheDocument();
        expect(screen.getByRole("columnheader", { name: "Advances written off" })).toBeInTheDocument();
        expect(screen.getByRole("columnheader", { name: "Advertising" })).toBeInTheDocument();
        expect(screen.queryByText("January 2026")).toBeNull();
    });

    it("show overhead:manage alone the expenses by month, without the company's profit", async () => {
        let askedCompany = false;
        renderApp("/company/overhead", withPermissions(rana, { revoke: [P.COMPANY_VIEW] }),
            http.get("/api/company/overview/monthly", () => { askedCompany = true; return HttpResponse.json(company.months); }),
            http.get("/api/company/overhead/monthly", () => HttpResponse.json(company.months.map((m) => ({ month: m.month, totals: [{ currency: "USD", total: 2310 }] })))),
            ...companyHandlers);
        const strip = (await screen.findByText("Last 13 months", { selector: ".kpi-label" })).closest(".kpis") as HTMLElement;
        // 13 months at $2,310
        expect(await within(strip).findByText(money.short(2310 * company.months.length))).toBeInTheDocument();
        expect(screen.queryByText("What company expenses do to each month")).toBeNull();
        expect(screen.queryByText("Share of this month's cost")).toBeNull();
        expect(askedCompany).toBe(false);
    });

    it("are read-only without overhead:manage", async () => {
        renderApp("/company/overhead", withPermissions(rana, { revoke: [P.OVERHEAD_MANAGE] }), ...companyHandlers);
        expect(await screen.findByText("Office rent")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add expense" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "AWS actions" })).not.toBeInTheDocument();
    });
});
