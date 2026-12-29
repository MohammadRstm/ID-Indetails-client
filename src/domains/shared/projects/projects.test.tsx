import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { P } from "@/app/permissions/codes";
import { fixtures, projectHandlers } from "@/test/fixtures";
import { overview } from "@/test/fixtures/overview";
import { site, siteHandlers } from "@/test/fixtures/site";
import { MONEY_AND_HIRING, personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

// A Design admin a super admin has handed the money to: admins don't hold it by default
const admin = withPermissions(personas.designAdmin, { grant: MONEY_AND_HIRING });
const firstRow = async () => (await screen.findByText("Haddad Holdings HQ fit-out")).closest("tr")!;

describe("the projects list's Filters panel", () => {
    const openPanel = async () => {
        await userEvent.click(await screen.findByRole("button", { name: /^Filters/ }));
        return screen.findByRole("dialog", { name: "Filters" });
    };
    const headings = (panel: HTMLElement) => within(panel).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    /** What the page asks the API for, the newest request last. */
    function listRequests() {
        const asked: URLSearchParams[] = [];
        const handler = http.get("/api/projects", ({ request }) => {
            const q = new URL(request.url).searchParams;
            if (q.get("pageSize") !== "1") asked.push(q);
            return HttpResponse.json(fixtures.projects);
        });
        return { asked, handler };
    }

    it("holds every filter in one button, grouped, instead of a row of dropdowns", async () => {
        renderApp("/design/projects", admin, ...projectHandlers);
        await firstRow();
        for (const label of ["Status", "Quarter", "Year", "Type", "Client", "Owner"]) expect(screen.queryByLabelText(label)).toBeNull();
        // only the search, the Filters button and the sort are on the page
        expect(screen.getByRole("textbox", { name: "Search projects or codes" })).toBeInTheDocument();
        expect(screen.getByLabelText("Sort")).toBeInTheDocument();
        expect(headings(await openPanel())).toEqual(["Status", "When", "Payment", "Type", "Client", "Owner"]);
    });

    it("leaves out the groups the person may not use", async () => {
        renderApp("/design/projects", withPermissions(admin, { revoke: [P.FINANCIAL_VIEW, P.CLIENT_VIEW, P.EMPLOYEE_VIEW] }), ...projectHandlers);
        await firstRow();
        expect(headings(await openPanel())).toEqual(["Status", "When"]);
    });

    it("narrows the list as choices are made, names what is on in chips under the bar, and takes one off", async () => {
        const { asked, handler } = listRequests();
        renderApp("/design/projects", admin, handler, ...projectHandlers);
        await firstRow();
        const panel = await openPanel();
        await userEvent.click(await within(panel).findByRole("radio", { name: "Cedar Bank SAL" }));
        await userEvent.click(within(panel).getByRole("button", { name: /^Completed/ }));
        await waitFor(() => expect(asked.at(-1)!.get("clientId")).toBe("3"));
        expect(asked.at(-1)!.get("status")).toBe("completed");

        // the panel ends by saying how many projects are left, and closes
        await userEvent.click(within(panel).getByRole("button", { name: /^Show \d+ projects?$/ }));
        expect(screen.queryByRole("dialog", { name: "Filters" })).toBeNull();
        expect(screen.getByRole("button", { name: "Filters, 2 on" })).toBeInTheDocument();
        const chips = screen.getByRole("group", { name: "Filters that are on" });
        expect(within(chips).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Remove filter: Completed", "Remove filter: Cedar Bank SAL", null]);

        await userEvent.click(within(chips).getByRole("button", { name: "Remove filter: Cedar Bank SAL" }));
        await waitFor(() => expect(asked.at(-1)!.get("clientId")).toBeNull());
        expect(asked.at(-1)!.get("status")).toBe("completed");

        // with nothing on, the list is the one already loaded at the start (no new request is needed for it)
        await userEvent.click(screen.getByRole("button", { name: "Clear all" }));
        await waitFor(() => expect(screen.queryByRole("group", { name: "Filters that are on" })).toBeNull());
        expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument();
        expect(await firstRow()).toBeInTheDocument();
    });

    it("clears the filters in the panel without clearing the search", async () => {
        const { asked, handler } = listRequests();
        renderApp("/design/projects", admin, handler, ...projectHandlers);
        await firstRow();
        await userEvent.type(screen.getByRole("textbox", { name: "Search projects or codes" }), "villa");
        const panel = await openPanel();
        await userEvent.click(within(panel).getByRole("button", { name: /^Archived/ }));
        await waitFor(() => expect(asked.at(-1)!.get("status")).toBe("archived"));
        expect(screen.getByRole("button", { name: "Filters, 1 on" })).toBeInTheDocument();

        await userEvent.click(within(panel).getByRole("button", { name: "Clear filters" }));
        await waitFor(() => expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument());
        expect(screen.queryByRole("group", { name: "Filters that are on" })).toBeNull();
        expect(screen.getByRole("textbox", { name: "Search projects or codes" })).toHaveValue("villa");
    });

    it("asks for a year only once a quarter is chosen", async () => {
        const { asked, handler } = listRequests();
        renderApp("/design/projects", admin, handler, ...projectHandlers);
        await firstRow();
        const panel = await openPanel();
        expect(within(panel).queryByRole("group", { name: "Year" })).toBeNull();
        await userEvent.click(within(panel).getByRole("button", { name: "Q3" }));
        expect(within(await within(panel).findByRole("group", { name: "Year" })).getAllByRole("button")).toHaveLength(2);
        await waitFor(() => expect(asked.at(-1)!.get("quarter")).toBe("3"));
        expect(asked.at(-1)!.get("year")).not.toBeNull();
    });

    it("scrolls a long list of clients inside the panel, and finds one by name", async () => {
        const many = Array.from({ length: 12 }, (_, i) => ({ ...fixtures.clients.items[0], id: 100 + i, displayName: `Client ${i + 1}` }));
        renderApp("/design/projects", admin, http.get("/api/clients", () => HttpResponse.json({ ...fixtures.clients, items: many, totalCount: 12 })), ...projectHandlers);
        await firstRow();
        const panel = await openPanel();
        const find = await within(panel).findByRole("textbox", { name: "Find a client" });
        const clients = within(panel).getByRole("radiogroup", { name: "Client" });
        expect(within(clients).getAllByRole("radio")).toHaveLength(14);
        await userEvent.type(find, "client 11");
        expect(within(clients).getAllByRole("radio").map((r) => r.textContent)).toEqual(["Client 11"]);
        await userEvent.clear(find);
        await userEvent.type(find, "zzz");
        expect(within(clients).queryByRole("radio")).toBeNull();
        expect(within(clients).getByText(/Nothing matches/)).toBeInTheDocument();
    });
});

describe("the projects list", () => {
    it("shows the money to people with financial:view", async () => {
        renderApp("/design/projects", admin, ...projectHandlers);
        expect(await screen.findByRole("columnheader", { name: "Revenue" })).toBeInTheDocument();
        expect(screen.getByRole("columnheader", { name: "Margin" })).toBeInTheDocument();
        // The totals' own line, once they have loaded.
        expect(await screen.findByText(`${fixtures.projectTotals.internalProjects} internal projects`)).toBeInTheDocument();
    });

    it("says on each row what is still owed, and can show only the projects still owed", async () => {
        const asked: (string | null)[] = [];
        renderApp("/design/projects?owing=1", admin,
            http.get("/api/projects", ({ request }) => {
                asked.push(new URL(request.url).searchParams.get("owing"));
                return HttpResponse.json(fixtures.projects);
            }), ...projectHandlers);
        expect(within(await firstRow()).getByText("Owes $29,600")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Remove filter: Still owed" })).toBeInTheDocument();
        expect(asked).toContain("true");
    });

    it.each([["design", personas.designAdmin], ["execution", personas.executionAdmin]])("shows the average price and its deviation above %s's projects", async (domain, person) => {
        renderApp(`/${domain}/projects`, withPermissions(person, { grant: MONEY_AND_HIRING }), ...projectHandlers);
        const figure = (label: string) => screen.getByText(label, { selector: ".kpi-label" }).closest(".kpi") as HTMLElement;
        await waitFor(() => expect(figure("Average price")).toHaveTextContent("$27.3k"));
        expect(figure("Average price")).toHaveTextContent("2 with a price");
        expect(figure("Standard deviation")).toHaveTextContent("± $12k");
        expect(figure("Standard deviation")).toHaveTextContent("usually $15.3k to $39.3k");
    });

    it("hides the money without financial:view, and never asks for it", async () => {
        let askedForTotals = false;
        renderApp("/design/projects", withPermissions(admin, { revoke: [P.FINANCIAL_VIEW] }),
            http.get("/api/projects/totals", () => { askedForTotals = true; return HttpResponse.json(fixtures.projectTotals); }),
            ...projectHandlers);
        await firstRow();
        expect(screen.queryByRole("columnheader", { name: "Revenue" })).toBeNull();
        expect(screen.queryByRole("columnheader", { name: "Profit" })).toBeNull();
        expect(screen.queryByText("Internal cost")).toBeNull();
        expect(askedForTotals).toBe(false);
    });

    it("shows a plain Design admin no money, and never asks for it", async () => {
        let askedForTotals = false;
        renderApp("/design/projects", personas.designAdmin,
            http.get("/api/projects/totals", () => { askedForTotals = true; return HttpResponse.json(fixtures.projectTotals); }),
            ...projectHandlers);
        await firstRow();
        expect(screen.queryByRole("columnheader", { name: "Revenue" })).toBeNull();
        expect(screen.queryByRole("columnheader", { name: "Margin" })).toBeNull();
        expect(screen.queryByRole("columnheader", { name: "Profit" })).toBeNull();
        expect(within(screen.getByRole("navigation")).queryByText("Financials")).toBeNull();
        expect(askedForTotals).toBe(false);
    });

    it("shows hours and activity only to people who see everyone's work", async () => {
        renderApp("/design/projects", withPermissions(admin, { revoke: [P.WORK_ENTRY_VIEW_ALL] }), ...projectHandlers);
        await firstRow();
        expect(screen.queryByRole("columnheader", { name: "Hours" })).toBeNull();
        expect(screen.queryByRole("columnheader", { name: "Activity" })).toBeNull();
    });

    it("says how many hours were logged this quarter to people with report:view", async () => {
        renderApp("/design/projects", admin, ...projectHandlers);
        const hours = Math.round(overview.overview.minutes / 60).toLocaleString("en-US");
        expect(await screen.findByText(new RegExp(`· ${hours}h logged this quarter$`))).toBeInTheDocument();
    });

    it("leaves the hours out without report:view, and never asks for them", async () => {
        let asked = false;
        renderApp("/design/projects", withPermissions(admin, { revoke: [P.REPORT_VIEW] }),
            http.get("/api/reports/overview", () => { asked = true; return HttpResponse.json(overview.overview); }),
            ...projectHandlers);
        expect(await screen.findByText(/^\d+ projects · \d+ active$/)).toBeInTheDocument();
        expect(asked).toBe(false);
    });

    it("offers New project only with project:create", async () => {
        renderApp("/design/projects", withPermissions(admin, { revoke: [P.PROJECT_CREATE] }), ...projectHandlers);
        await firstRow();
        expect(screen.queryByRole("button", { name: /new project/i })).toBeNull();
    });

    it("makes a new project internal for someone who can't see the clients, and says why", async () => {
        renderApp("/design/projects", withPermissions(admin, { revoke: [P.CLIENT_VIEW] }), ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: /new project/i }));
        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getByRole("button", { name: "Client project" })).toBeDisabled();
        expect(within(dialog).getByRole("button", { name: "Internal" })).toHaveClass("on");
        expect(within(dialog).queryByRole("button", { name: /search clients/i })).toBeNull();
    });

    it("opens the client list of New project over the page, not inside the window", async () => {
        renderApp("/design/projects", admin, ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: /new project/i }));
        const dialog = await screen.findByRole("dialog");
        await userEvent.click(within(dialog).getByRole("button", { name: /search clients/i }));
        const find = await screen.findByLabelText("Find a client");
        expect(dialog.contains(find)).toBe(false);
    });

    it("keeps the row menu to what the person may do", async () => {
        renderApp("/design/projects", admin, ...projectHandlers);
        await userEvent.click(within(await firstRow()).getByRole("button", { name: "Project actions" }));
        expect(screen.getByRole("button", { name: "Export report" })).toBeInTheDocument();
        expect(screen.getByText("Set status")).toBeInTheDocument();
    });

    it("drops the report and status items without their permissions", async () => {
        renderApp("/design/projects", withPermissions(admin, { revoke: [P.WORK_ENTRY_VIEW_ALL, P.PROJECT_CHANGE_STATUS] }), ...projectHandlers);
        await userEvent.click(within(await firstRow()).getByRole("button", { name: "Project actions" }));
        expect(screen.getByRole("button", { name: "Open project" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Export report" })).toBeNull();
        expect(screen.queryByText("Set status")).toBeNull();
    });
});

describe("a project", () => {
    it("lets people with project:change_status close it or put it on hold", async () => {
        renderApp("/design/projects/1", admin, ...projectHandlers);
        expect(await screen.findByRole("button", { name: /mark as done/i })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Project status" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "More actions" })).toBeInTheDocument();
        // the payment is among the project's details
        await userEvent.click(screen.getByRole("button", { name: "Details" }));
        expect(within(await screen.findByRole("dialog", { name: "Project details" })).getByText("Payment")).toBeInTheDocument();
    });

    it("only shows the status to everyone else", async () => {
        renderApp("/design/projects/1", withPermissions(admin, { revoke: [P.PROJECT_CHANGE_STATUS] }), ...projectHandlers);
        await screen.findByRole("heading", { name: "Haddad Holdings HQ fit-out" });
        expect(screen.queryByRole("button", { name: /mark as done/i })).toBeNull();
        expect(screen.queryByRole("button", { name: "Project status" })).toBeNull();
        // the menu keeps the money actions they may still take, without the status ones
        await userEvent.click(screen.getByRole("button", { name: "More actions" }));
        expect(screen.queryByRole("button", { name: "Put on hold" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Archive project" })).toBeNull();
        expect(screen.getByRole("button", { name: "Add project expense" })).toBeInTheDocument();
    });

    it("has no menu at all for someone who can change neither the status nor the money", async () => {
        renderApp("/design/projects/1", withPermissions(admin, { revoke: [P.PROJECT_CHANGE_STATUS, P.PROJECT_EDIT, P.EXPENSE_MANAGE, P.INVOICE_CREATE, P.PAYMENT_RECORD] }), ...projectHandlers);
        await screen.findByRole("heading", { name: "Haddad Holdings HQ fit-out" });
        expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();
    });

    it("puts it on hold through the API", async () => {
        let held = false;
        renderApp("/design/projects/1", admin,
            http.post("/api/projects/1/hold", () => { held = true; return HttpResponse.json({ ...fixtures.project, status: "hold" }); }),
            ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Put on hold" }));
        await waitFor(() => expect(held).toBe(true));
        // the menu has closed by now; the toast still comes
        expect(await screen.findByText("Haddad Holdings HQ fit-out is now on hold")).toBeInTheDocument();
    });

    it("hides the payment without financial:view", async () => {
        renderApp("/design/projects/1", withPermissions(admin, { revoke: [P.FINANCIAL_VIEW] }), ...projectHandlers);
        await screen.findByRole("heading", { name: "Haddad Holdings HQ fit-out" });
        expect(within(document.querySelector(".page-head") as HTMLElement).queryByText(/^Payment/)).toBeNull();
    });

    it("shows a plain Design admin neither the payment nor the money actions", async () => {
        renderApp("/design/projects/1", personas.designAdmin, ...projectHandlers);
        await screen.findByRole("heading", { name: "Haddad Holdings HQ fit-out" });
        expect(within(document.querySelector(".page-head") as HTMLElement).queryByText(/^Payment/)).toBeNull();
        await userEvent.click(screen.getByRole("button", { name: "More actions" }));
        expect(screen.getByRole("button", { name: "Put on hold" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /customer payment/i })).toBeNull();
        expect(screen.queryByRole("button", { name: "Add project expense" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Record a client payment" })).toBeNull();
        expect(within(screen.getByRole("navigation")).queryByText("Financials")).toBeNull();
    });

    it("says so when the project isn't there", async () => {
        renderApp("/design/projects/99", admin,
            http.get("/api/projects/99", () => HttpResponse.json({ type: "not_found", code: "project_not_found", message: "Not found." }, { status: 404 })),
            ...projectHandlers);
        expect(await screen.findByText("Project not found")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Back to projects" })).toHaveAttribute("href", "/design/projects");
    });

    it("won't open the requirements tab from a link without requirement:view", async () => {
        renderApp("/design/projects/1?tab=requirements", withPermissions(admin, { revoke: [P.REQUIREMENT_VIEW] }), ...projectHandlers);
        await screen.findByRole("heading", { name: "Haddad Holdings HQ fit-out" });
        expect(screen.queryByRole("tab", { name: /requirements/i })).toBeNull();
        expect(screen.queryByText("Add a requirement")).toBeNull();
    });
});

describe("a new project and its details", () => {
    it("says what is missing instead of doing nothing, and sends where the work is", async () => {
        const bodies: Record<string, unknown>[] = [];
        renderApp("/design/projects?new=1", admin,
            http.post("/api/projects", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ ...fixtures.project, id: 77, title: "Villa interiors" }, { status: 201 });
            }),
            ...projectHandlers);
        const dialog = await screen.findByRole("dialog", { name: "New project" });
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        expect(within(dialog).getByText("Give the project a name.")).toBeInTheDocument();
        expect(within(dialog).getByText("Choose who the project is for, or make it internal.")).toBeInTheDocument();
        expect(bodies).toEqual([]);

        await userEvent.type(within(dialog).getByLabelText("Project name"), "Villa interiors");
        expect(within(dialog).queryByText("Give the project a name.")).toBeNull();
        await userEvent.click(within(dialog).getByRole("button", { name: "Internal" }));
        await userEvent.type(within(dialog).getByLabelText(/Location/), "Broummana");
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ title: "Villa interiors", billingType: "internal", location: "Broummana" })]));
    });

    it("shows where a project is, and edits it with the rest of its details", async () => {
        const bodies: Record<string, unknown>[] = [];
        const located = { ...fixtures.project, location: "Achrafieh, Beirut" };
        renderApp("/design/projects/1", admin,
            http.get("/api/projects/1", () => HttpResponse.json(located)),
            http.put("/api/projects/1", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ ...located, location: "Jounieh" });
            }),
            ...projectHandlers);
        // where it is shows among its details, which lead on to Edit details
        await userEvent.click(await screen.findByRole("button", { name: "Details" }));
        const about = await screen.findByRole("dialog", { name: "Project details" });
        expect(await within(about).findByText("Achrafieh, Beirut")).toBeInTheDocument();
        await userEvent.click(within(about).getByRole("button", { name: "Edit details" }));
        const dialog = await screen.findByRole("dialog", { name: "Edit project details" });
        const where = within(dialog).getByLabelText(/Location/);
        await userEvent.clear(where);
        await userEvent.type(where, "Jounieh");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        // the rest goes back as it was, the owner included
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ title: fixtures.project.title, location: "Jounieh", ownerId: fixtures.project.owner.id })]));
    });

    it("leaves the customer payment to whoever may see the money, and asks the departments", async () => {
        const bodies: Record<string, unknown>[] = [];
        renderApp(`/design/projects?new=1&client=${fixtures.client.id}`, personas.designAdmin,
            http.post("/api/projects", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ ...fixtures.project, id: 77, title: "Villa interiors" }, { status: 201 });
            }),
            ...projectHandlers);
        const dialog = await screen.findByRole("dialog", { name: "New project" });
        expect(within(dialog).queryByLabelText("Customer payment")).toBeNull();
        expect(within(dialog).queryByText("Customer payment")).toBeNull();
        await userEvent.type(within(dialog).getByLabelText("Project name"), "Villa interiors");
        // a client project's departments split its payment: one at least
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        expect(within(dialog).getByText("Choose the departments working on it.")).toBeInTheDocument();
        expect(bodies).toEqual([]);
        await userEvent.click(await within(dialog).findByRole("button", { name: "Architecture" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Interiors" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({
            billingType: "client", clientId: fixtures.client.id, revenue: null, departmentIds: [12, 13],
        })]));
    });

    it("asks the customer payment of a super admin", async () => {
        renderApp(`/design/projects?new=1&client=${fixtures.client.id}`, personas.superAdmin, ...projectHandlers);
        const dialog = await screen.findByRole("dialog", { name: "New project" });
        expect(within(dialog).getByLabelText("Customer payment")).toBeInTheDocument();
    });

    it("keeps editing to people with project:edit", async () => {
        renderApp("/design/projects/1", withPermissions(admin, { revoke: [P.PROJECT_EDIT] }), ...projectHandlers);
        await screen.findByRole("heading", { name: fixtures.project.title });
        const menu = screen.queryByRole("button", { name: "More actions" });
        if (menu) await userEvent.click(menu);
        expect(screen.queryByRole("button", { name: "Edit details" })).toBeNull();
    });
});

describe("a new Execution project", () => {
    // an Execution admin a super admin has handed the money to
    const karim = withPermissions(personas.executionAdmin, { grant: MONEY_AND_HIRING });
    const newProject = () => screen.findByRole("dialog", { name: "New project" });

    it("asks for the supervision and the TVA, with no agreed amount to type in", async () => {
        renderApp("/execution/projects?new=1", karim, ...siteHandlers, ...projectHandlers);
        const dialog = await newProject();
        expect(within(dialog).queryByLabelText("Customer payment")).toBeNull();
        expect(within(dialog).getByLabelText("Supervision")).toHaveValue("10");
        expect(within(dialog).getByLabelText("TVA")).toHaveValue("11");
        expect(within(dialog).queryByLabelText("Initial payment received")).toBeNull();
        expect(within(dialog).queryByLabelText(/Material profit/i)).toBeNull();
    });

    it("stars what is required and says what is optional", async () => {
        renderApp("/execution/projects?new=1", karim, ...siteHandlers, ...projectHandlers);
        const dialog = await newProject();
        const label = (name: string) => within(dialog).getByText(name, { selector: "label" });
        expect(label("Project name")).toHaveClass("required");
        expect(label("Supervision")).toHaveClass("required");
        expect(label("TVA")).toHaveClass("required");
        expect(within(dialog).getByLabelText("Location")).toHaveAttribute("placeholder", expect.stringMatching(/^Optional/));
    });

    it("sends the supervision and the TVA a super admin gives it, and no agreed amount", async () => {
        const bodies: Record<string, unknown>[] = [];
        renderApp(`/execution/projects?new=1&client=${fixtures.client.id}`, personas.superAdmin,
            http.post("/api/projects", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ ...fixtures.project, id: 78, title: "Harbour offices" }, { status: 201 });
            }),
            ...siteHandlers, ...projectHandlers);
        const dialog = await newProject();
        await userEvent.type(within(dialog).getByLabelText("Project name"), "Harbour offices");
        const supervision = within(dialog).getByLabelText("Supervision");
        await userEvent.clear(supervision);
        await userEvent.type(supervision, "8");
        const tva = within(dialog).getByLabelText("TVA");
        await userEvent.clear(tva);
        await userEvent.type(tva, "5");
        await userEvent.click(await within(dialog).findByRole("button", { name: /Tarek Nasser/ }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ supervisionRate: 0.08, tvaRate: 0.05, staffIds: [5] })]));
        expect(bodies[0]).not.toHaveProperty("projectFee");
        expect(bodies[0]).not.toHaveProperty("initialPayment");
        await screen.findByRole("heading", { name: site.project.title });
    });

    it("leaves the supervision and the TVA to a super admin for a plain Execution admin", async () => {
        const bodies: Record<string, unknown>[] = [];
        renderApp(`/execution/projects?new=1&client=${fixtures.client.id}`, personas.executionAdmin,
            http.post("/api/projects", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ ...fixtures.project, id: 77, title: "Lobby works" }, { status: 201 });
            }),
            ...siteHandlers, ...projectHandlers);
        const dialog = await newProject();
        expect(within(dialog).queryByLabelText("Supervision")).toBeNull();
        expect(within(dialog).queryByLabelText("TVA")).toBeNull();
        expect(within(dialog).queryByText("Money")).toBeNull();
        await userEvent.type(within(dialog).getByLabelText("Project name"), "Lobby works");
        // its staff can come later
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ supervisionRate: null, tvaRate: null, staffIds: [] })]));
    });
});

describe("requirements", () => {
    it("can be added and ticked by people with requirement:manage", async () => {
        renderApp("/design/projects/1?tab=requirements", admin, ...projectHandlers);
        expect(await screen.findByText("Add a requirement")).toBeInTheDocument();
        expect(await screen.findAllByRole("checkbox", { name: "Done" })).toHaveLength(fixtures.requirements.items.length);
    });

    it("can only be ticked by their assignee with requirement:complete_own", async () => {
        const mine = fixtures.requirements.items.find((r) => !r.isDone)!;
        const list = {
            ...fixtures.requirements,
            items: fixtures.requirements.items.map((r) => ({ ...r, assignees: r.id === mine.id ? [{ id: admin.id, name: "Nadia Test" }] : [] })),
        };
        let ticked = false;
        renderApp("/design/projects/1?tab=requirements", withPermissions(admin, { revoke: [P.REQUIREMENT_MANAGE] }),
            http.get("/api/projects/1/requirements", () => HttpResponse.json(list)),
            http.post(`/api/projects/1/requirements/${mine.id}/done`, () => { ticked = true; return HttpResponse.json({ ...mine, isDone: true }); }),
            ...projectHandlers);

        await screen.findByText(mine.text);
        expect(screen.queryByText("Add a requirement")).toBeNull();
        const boxes = screen.getAllByRole("checkbox", { name: "Done" });
        expect(boxes).toHaveLength(1);
        await userEvent.click(boxes[0]);
        await waitFor(() => expect(ticked).toBe(true));
    });
});

describe("meetings", () => {
    it("can be set by employees with meeting:create", async () => {
        renderApp("/design/meetings", personas.designEmployee, ...projectHandlers);
        expect(await screen.findByRole("button", { name: /new meeting/i })).toBeInTheDocument();
    });

    it("are asked for by the page's own domain", async () => {
        const asked: (string | null)[] = [];
        renderApp("/design/meetings", personas.designEmployee,
            http.get("/api/meetings", ({ request }) => { asked.push(new URL(request.url).searchParams.get("domain")); return HttpResponse.json(fixtures.meetings); }),
            ...projectHandlers);
        await screen.findByRole("button", { name: /new meeting/i });
        await waitFor(() => expect(asked.length).toBeGreaterThan(0));
        expect(new Set(asked)).toEqual(new Set(["design"]));
    });

    it("keep the New meeting window its size while the end time's list is open", async () => {
        renderApp("/design/meetings", personas.designEmployee, ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: /new meeting/i }));
        const dialog = await screen.findByRole("dialog");
        await userEvent.click(within(dialog).getByLabelText("End"));
        const list = document.querySelector(".pop.floating");
        expect(list).not.toBeNull();
        expect(dialog.contains(list)).toBe(false);
    });

    it("are read-only without meeting:create", async () => {
        renderApp("/design/meetings", withPermissions(personas.designEmployee, { revoke: [P.MEETING_CREATE] }), ...projectHandlers);
        await screen.findByText(/that already happened/);
        expect(screen.queryByRole("button", { name: /new meeting/i })).toBeNull();
    });
});

describe("a project's codes", () => {
    it("are suggested as a new project is named, and sent as they were typed", async () => {
        const bodies: Record<string, unknown>[] = [];
        renderApp("/design/projects?new=1", admin,
            http.post("/api/projects", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ ...fixtures.project, id: 77, title: "Villa Kadmous" }, { status: 201 });
            }),
            ...projectHandlers);
        const dialog = await screen.findByRole("dialog", { name: "New project" });
        const code = within(dialog).getByLabelText("Project code");
        const building = within(dialog).getByLabelText("Building code");
        await waitFor(() => expect(code).toHaveValue("ID26Q4007"));
        await userEvent.type(within(dialog).getByLabelText("Project name"), "Villa Kadmous");
        expect(building).toHaveValue("VK");
        expect(within(dialog).getByText("ID26Q4007-VK")).toBeInTheDocument();

        // typed in, the building code stops following the name
        await userEvent.type(building, "2");
        await userEvent.type(within(dialog).getByLabelText("Project name"), " Finishing");
        expect(building).toHaveValue("VK2");

        await userEvent.click(within(dialog).getByRole("button", { name: "Internal" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        // left as suggested, the project code is the API's to give
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ title: "Villa Kadmous Finishing", projectCode: null, buildingCode: "VK2" })]));
    });

    it("say live when a project code is badly formed or already used, and offer the next one", async () => {
        renderApp("/design/projects?new=1", admin,
            http.get("/api/projects/next-code", ({ request }) => HttpResponse.json({
                projectCode: "ID26Q4007",
                takenBy: new URL(request.url).searchParams.get("check") === "ID26Q4003" ? { id: 3, title: "Cedar Bank branch refresh" } : null,
            })),
            ...projectHandlers);
        const dialog = await screen.findByRole("dialog", { name: "New project" });
        const code = within(dialog).getByLabelText("Project code");
        await waitFor(() => expect(code).toHaveValue("ID26Q4007"));

        await userEvent.clear(code);
        await userEvent.type(code, "id26q5");
        await userEvent.tab();
        expect(within(dialog).getByText(/^Use the form ID26Q4001/)).toBeInTheDocument();

        await userEvent.clear(code);
        await userEvent.type(code, "id26q4003");
        expect(await within(dialog).findByText(/ID26Q4003 is already the code of Cedar Bank branch refresh/)).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Use ID26Q4007" }));
        expect(code).toHaveValue("ID26Q4007");
        expect(within(dialog).queryByText(/is already the code of/)).toBeNull();
    });

    it("show first in the projects table, and with the project's name on its page", async () => {
        renderApp("/design/projects", admin, ...projectHandlers);
        const row = await firstRow();
        expect(within(row).getByText("ID26Q3001-HHHFO")).toBeInTheDocument();
        expect(within(row).getAllByRole("cell")[0]).toHaveTextContent("ID26Q3001-HHHFO");
    });

    it("are changed with the rest of the details, and a code another project has is shown beside it", async () => {
        const bodies: Record<string, unknown>[] = [];
        renderApp("/design/projects/1", admin,
            http.put("/api/projects/1", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ type: "business_rule", code: "project_code_taken", message: "ID26Q3002 is already the code of Villa Mounir interiors.", traceId: "t" }, { status: 422 });
            }),
            ...projectHandlers);
        expect(await screen.findByText("ID26Q3001-HHHFO")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "More actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Edit details" }));
        const dialog = await screen.findByRole("dialog", { name: "Edit project details" });
        const code = within(dialog).getByLabelText("Project code");
        expect(code).toHaveValue("ID26Q3001");
        expect(within(dialog).getByLabelText("Building code")).toHaveValue("HHHFO");

        await userEvent.clear(code);
        await userEvent.type(code, "ID26Q3002");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ projectCode: "ID26Q3002", buildingCode: "HHHFO" })]));
        expect(await within(dialog).findByText("ID26Q3002 is already the code of Villa Mounir interiors.")).toBeInTheDocument();
    });
});

describe("the CFA price", () => {
    // admins see project money once a super admin hands it to them
    const noMoney = withPermissions(admin, { revoke: [P.FINANCIAL_VIEW] });
    const priced = { ...fixtures.project, money: { ...fixtures.project.money!, cfaPrice: 15_000_000 } };

    it("shows in the project's details and is changed there by whoever sees the money, in whole francs", async () => {
        const edited: Record<string, unknown>[] = [];
        renderApp("/design/projects/1", admin,
            http.get("/api/projects/1", () => HttpResponse.json(priced)),
            http.put("/api/projects/1", async ({ request }) => { edited.push((await request.json()) as Record<string, unknown>); return HttpResponse.json(priced); }),
            ...projectHandlers);
        // among the project's details, which open from its title
        await userEvent.click(await screen.findByRole("button", { name: "Details" }));
        const details = await screen.findByRole("dialog", { name: "Project details" });
        expect(within(details).getByText("15,000,000 CFA")).toBeInTheDocument();
        // and on to Edit details from there
        await userEvent.click(within(details).getByRole("button", { name: "Edit details" }));
        const dialog = await screen.findByRole("dialog", { name: "Edit project details" });
        const field = within(dialog).getByLabelText(/CFA price/);
        expect(field).toHaveValue("15,000,000");
        await userEvent.clear(field);
        // no cents in francs: the point is refused
        await userEvent.type(field, "16500000.5");
        expect((field as HTMLInputElement).value).not.toContain(".");
        await userEvent.clear(field);
        await userEvent.type(field, "16500000");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(edited).toEqual([expect.objectContaining({ cfaPrice: 16_500_000 })]));
    });

    it("is set when the project is created", async () => {
        const created: Record<string, unknown>[] = [];
        renderApp("/design/projects?new=1", admin,
            http.post("/api/projects", async ({ request }) => {
                created.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ ...fixtures.project, id: 77, title: "Dakar offices" }, { status: 201 });
            }),
            ...projectHandlers);
        const dialog = await screen.findByRole("dialog", { name: "New project" });
        await userEvent.type(within(dialog).getByLabelText("Project name"), "Dakar offices");
        await userEvent.click(within(dialog).getByRole("button", { name: "Internal" }));
        await userEvent.type(within(dialog).getByLabelText(/CFA price/), "15000000");
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        await waitFor(() => expect(created).toEqual([expect.objectContaining({ title: "Dakar offices", cfaPrice: 15_000_000 })]));
    });

    it("isn't there for someone who doesn't see the money, whose save leaves it as it is", async () => {
        const edited: Record<string, unknown>[] = [];
        renderApp("/design/projects/1", noMoney,
            http.put("/api/projects/1", async ({ request }) => { edited.push((await request.json()) as Record<string, unknown>); return HttpResponse.json(fixtures.project); }),
            ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Edit details" }));
        const dialog = await screen.findByRole("dialog", { name: "Edit project details" });
        expect(within(dialog).queryByLabelText(/CFA price/)).toBeNull();
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(edited).toHaveLength(1));
        expect(edited[0]).not.toHaveProperty("cfaPrice");
    });
});
