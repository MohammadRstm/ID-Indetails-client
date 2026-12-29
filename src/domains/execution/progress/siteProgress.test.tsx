import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Schemas } from "@/api/types";
import { P } from "@/app/permissions/codes";
import { settingsHandlers } from "@/test/fixtures/settings";
import { site, siteHandlers } from "@/test/fixtures/site";
import { siteProgress } from "@/test/fixtures/siteProgress";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

const page = "/execution/projects/7?tab=timeline";
const karim = personas.executionAdmin;
const tarek = personas.executionEmployee;

// Wednesday 30 September 2026, noon in Beirut: the day the fixtures were worked out for
beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-30T09:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const shows = (progress: Schemas["SiteProgressResponse"]) => http.get("/api/projects/:id/work-items", () => HttpResponse.json(progress));
const row = (name: string) => screen.findByRole("button", { name: new RegExp(`^${name}`) });
/** The PUT of a site's work types, keeping what was sent. */
function saves(answer: () => Response = () => HttpResponse.json(siteProgress.managed)) {
    const sent: unknown[] = [];
    return { sent, handler: http.put("/api/projects/:id/work-items", async ({ request }) => { sent.push(await request.json()); return answer(); }) };
}
async function setDate(box: HTMLElement, day: string) {
    await userEvent.clear(box);
    await userEvent.type(box, `${day}{Enter}`);
}

describe("a site's Timeline tab", () => {
    it("shows each work type's progress against its dates, and the whole site's", async () => {
        renderApp(page, karim, ...siteHandlers);
        expect(await row("HVAC")).toHaveTextContent("On track60% · due Nov 30 (61 days left)");
        expect(await row("Paint")).toHaveTextContent("Late52% · due Sep 25 (5 days late)");
        expect(await row("Wood work")).toHaveTextContent("Behind plan20%");
        expect(await row("Furniture")).toHaveTextContent("Not started0%");
        expect(screen.getByText("1 late, 1 behind plan")).toBeInTheDocument();
        expect(screen.getByText("0 of 4")).toBeInTheDocument();
        expect(screen.getByText("Every work type counts equally.")).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole("img", { name: "The whole site's progress over time" }).querySelector("path")).not.toBeNull());
    });

    it("tells whoever leads the site what needs attention, and counts it on the tab", async () => {
        renderApp(page, karim, shows({ ...siteProgress.managed, warnings: siteProgress.warnings }), ...siteHandlers);
        const list = await screen.findByRole("list", { name: "Needs attention" });
        expect(within(list).getAllByRole("listitem").map((i) => i.textContent)).toEqual([
            "Paint is 5 days late52% done",
            "Wood work is behind its plan20% done, 60% planned by today",
            "Nothing logged on Wood work for 10 days20% done",
        ]);
        expect(screen.getByRole("tab", { name: "Timeline 3" })).toBeInTheDocument();
    });

    it("keeps the warnings to whoever leads the site", async () => {
        renderApp(page, tarek, shows({ ...siteProgress.seen, warnings: siteProgress.warnings }), ...siteHandlers);
        expect(await row("Paint")).toBeInTheDocument();
        expect(screen.queryByRole("list", { name: "Needs attention" })).toBeNull();
        expect(screen.getByRole("tab", { name: "Timeline" })).toBeInTheDocument();
    });

    it("opens a work type to how it moved: who and when", async () => {
        renderApp(page, karim, ...siteHandlers);
        await userEvent.click(await row("HVAC"));
        const dialog = await screen.findByRole("dialog", { name: "HVAC" });
        expect(within(dialog).getByText("60% planned by today")).toBeInTheDocument();
        const moves = within(await within(dialog).findByRole("list", { name: "How it moved" })).getAllByRole("listitem");
        // newest first, and only this work type's
        expect(moves.map((m) => m.textContent)).toEqual([
            "Corrected from 10% to 60%Sep 20, 2026 · Rami DaherDucts are up on both floors.",
            "Put on the site at 10%Jul 2, 2026 · Karim Jaber",
        ]);
    });

    it("says how far a log took the work, never how long it took", async () => {
        const by = { id: 10, name: "Jad Sayegh" };
        const history: Schemas["SiteProgressHistoryResponse"] = {
            ...siteProgress.history,
            reports: [
                { workItemId: 2, kind: "work", at: "2026-09-21T08:00:00Z", progressPct: 60, previousPct: null, by, reason: null },
                { workItemId: 2, kind: "work", at: "2026-09-24T08:00:00Z", progressPct: 52, previousPct: 60, by, reason: null },
                { workItemId: 2, kind: "work", at: "2026-09-25T08:00:00Z", progressPct: 52, previousPct: 52, by, reason: null },
            ],
        };
        renderApp(page, tarek, http.get("/api/projects/:id/work-items/history", () => HttpResponse.json(history)), ...siteHandlers);
        await userEvent.click(await row("Paint"));
        const dialog = await screen.findByRole("dialog", { name: "Paint" });
        const moves = within(await within(dialog).findByRole("list", { name: "How it moved" })).getAllByRole("listitem");
        expect(moves.map((m) => m.textContent)).toEqual([
            "Work logged, still 52%Sep 25, 2026 · Jad Sayegh",
            "Work logged: from 60% to 52%Sep 24, 2026 · Jad Sayegh",
            "Work logged: from 0% to 60%Sep 21, 2026 · Jad Sayegh",
        ]);
    });

    it("is read-only for the site's staff, who set nothing up and correct nothing", async () => {
        renderApp(page, tarek, shows(siteProgress.seen), ...siteHandlers);
        await userEvent.click(await row("HVAC"));
        const dialog = await screen.findByRole("dialog", { name: "HVAC" });
        expect(within(dialog).queryByRole("button", { name: "Correct its percentage" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Work types and dates" })).not.toBeInTheDocument();
    });

    it("says a site without work types keeps its progress until someone picks them", async () => {
        renderApp(page, tarek, shows({ ...siteProgress.notSetUp, canManage: false, canChange: false }), ...siteHandlers);
        expect(await screen.findByText("Its owner or an Execution admin picks them. Until then its progress stays at 33%.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Pick its work types" })).not.toBeInTheDocument();
    });

    it("keeps a completed site's work types as they were left, no longer late", async () => {
        const done = { ...site.project, status: "completed", completedAt: "2026-09-28T09:00:00Z" };
        renderApp(page, karim, http.get("/api/projects/:id", () => HttpResponse.json(done)), shows({ ...siteProgress.seen, progressPct: 100, canManage: true }), ...siteHandlers);
        expect(await screen.findByText(/This site is completed, so it counts as 100% done/)).toBeInTheDocument();
        expect(await row("Paint")).toHaveTextContent(/^Paint52% · due Sep 25$/);
        expect(screen.queryByText("Need attention")).not.toBeInTheDocument();
    });

    it("replaces setting a site's progress by hand, and its requirements stop driving it", async () => {
        renderApp("/execution/projects/7?tab=requirements", withPermissions(karim, { grant: [P.PROJECT_EDIT, P.REQUIREMENT_VIEW] }), ...siteHandlers);
        expect(await screen.findByText(/The site's progress comes from its work types, on its Timeline\./)).toBeInTheDocument();
        expect(screen.queryByText("progress = done ÷ total")).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "More actions" }));
        expect(screen.getByRole("button", { name: "Edit details" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Progress" })).not.toBeInTheDocument();
    });
});

describe("setting a site up", () => {
    const open = async (...handlers: Parameters<typeof renderApp>[2][]) => {
        renderApp(page, karim, ...handlers, shows(siteProgress.notSetUp), ...siteHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "Pick its work types" }));
        const dialog = await screen.findByRole("dialog", { name: "Set up the site's progress" });
        await within(dialog).findByRole("button", { name: "HVAC" });
        return dialog;
    };

    it("sends the site's deadline and each work type picked, starting where it is today", async () => {
        const put = saves();
        const dialog = await open(put.handler);
        expect(within(dialog).getByText("This site is at 33% now.")).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "HVAC" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Paint" }));

        const hvac = within(dialog).getByRole("group", { name: "HVAC" });
        // a new one ends with the site until it is given its own deadline
        expect(within(hvac).getByLabelText("Deadline")).toHaveValue("Dec 27, 2026");
        await setDate(within(hvac).getByLabelText("Start"), "2026-07-01");
        await setDate(within(hvac).getByLabelText("Deadline"), "2026-11-30");
        await userEvent.type(within(hvac).getByLabelText("Done so far (%)"), "40");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

        await waitFor(() => expect(put.sent).toEqual([{
            siteDeadline: "2026-12-27",
            items: [
                { workTypeId: 1, startsOn: "2026-07-01", deadline: "2026-11-30", weight: null, progressPct: 40 },
                { workTypeId: 2, startsOn: null, deadline: "2026-12-27", weight: null, progressPct: null },
            ],
        }]));
        expect(await screen.findByText("Work types saved")).toBeInTheDocument();
    });

    it("says what is wrong beside each field, and sends nothing until it is right", async () => {
        const put = saves();
        const dialog = await open(put.handler);
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        expect(within(dialog).getByText("Pick at least one work type.")).toBeInTheDocument();

        await userEvent.click(within(dialog).getByRole("button", { name: "HVAC" }));
        const hvac = within(dialog).getByRole("group", { name: "HVAC" });
        await setDate(within(hvac).getByLabelText("Deadline"), "2027-01-15");
        expect(within(hvac).getByText("The site's deadline is Dec 27, 2026.")).toBeInTheDocument();
        await setDate(within(hvac).getByLabelText("Start"), "2026-06-01");
        expect(within(hvac).getByText("The site starts on Jun 27, 2026.")).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        expect(put.sent).toEqual([]);

        // the one that ends too late can be brought back to the site's deadline
        await userEvent.click(within(dialog).getByRole("button", { name: "Move HVAC to Dec 27, 2026" }));
        expect(within(hvac).getByLabelText("Deadline")).toHaveValue("Dec 27, 2026");
    });

    it("takes weights that make 100%, starting from the equal ones", async () => {
        const put = saves();
        const dialog = await open(put.handler);
        for (const name of ["HVAC", "Paint"]) await userEvent.click(within(dialog).getByRole("button", { name }));
        await userEvent.click(within(dialog).getByRole("checkbox", { name: "Every work type counts equally" }));
        const weight = (name: string) => within(within(dialog).getByRole("group", { name })).getByLabelText("Weight (%)");
        expect(weight("HVAC")).toHaveValue("50");
        await userEvent.clear(weight("HVAC"));
        await userEvent.type(weight("HVAC"), "70");
        expect(within(dialog).getByText("The weights add up to 120%: they must make 100%.")).toBeInTheDocument();
        await userEvent.clear(weight("Paint"));
        await userEvent.type(weight("Paint"), "30");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(put.sent).toEqual([expect.objectContaining({
            items: [expect.objectContaining({ workTypeId: 1, weight: 0.7 }), expect.objectContaining({ workTypeId: 2, weight: 0.3 })],
        })]));
    });

    it("shows what the API refuses beside the field it is about", async () => {
        const put = saves(() => HttpResponse.json({
            type: "validation", code: "validation_failed", message: "One or more fields are invalid.", errors: { "items[0].deadline": ["This is before the site starts (27 Jun 2026)."] },
        }, { status: 400 }));
        const dialog = await open(put.handler);
        await userEvent.click(within(dialog).getByRole("button", { name: "HVAC" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        expect(await within(within(dialog).getByRole("group", { name: "HVAC" })).findByText("This is before the site starts (27 Jun 2026).")).toBeInTheDocument();
    });

    it("changes a site already set up: one taken off is named, and one on it is corrected elsewhere", async () => {
        const put = saves();
        renderApp(page, karim, put.handler, ...siteHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "Work types and dates" }));
        const dialog = await screen.findByRole("dialog", { name: "Work types and dates" });
        const furniture = await within(dialog).findByRole("button", { name: "Furniture" });
        expect(furniture).toHaveAttribute("aria-pressed", "true");
        const hvac = within(dialog).getByRole("group", { name: "HVAC" });
        expect(within(hvac).getByText("at 60%")).toBeInTheDocument();
        expect(within(hvac).queryByLabelText("Done so far (%)")).not.toBeInTheDocument();
        await userEvent.click(furniture);
        expect(within(dialog).getByText("Taken off: Furniture. What was reported on it is kept.")).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(put.sent).toHaveLength(1));
        expect((put.sent[0] as { items: { workTypeId: number; progressPct: unknown }[] }).items.map((i) => [i.workTypeId, i.progressPct])).toEqual([[1, null], [2, null], [3, null]]);
    });
});

describe("correcting a work type's percentage", () => {
    it("asks for a different figure and why, then sends both", async () => {
        const sent: unknown[] = [];
        renderApp(page, karim,
            http.post("/api/projects/:id/work-items/:itemId/progress", async ({ request, params }) => {
                sent.push([params.itemId, await request.json()]);
                return HttpResponse.json(siteProgress.managed);
            }),
            ...siteHandlers);
        await userEvent.click(await row("HVAC"));
        await userEvent.click(await screen.findByRole("button", { name: "Correct its percentage" }));
        const dialog = await screen.findByRole("dialog", { name: "Correct HVAC" });
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        expect(within(dialog).getByText("It is already at 60%.")).toBeInTheDocument();
        expect(within(dialog).getByText("Say why it changes.")).toBeInTheDocument();
        expect(sent).toEqual([]);

        const pct = within(dialog).getByLabelText("How much is done (%)");
        await userEvent.clear(pct);
        await userEvent.type(pct, "45");
        await userEvent.type(within(dialog).getByLabelText("Why it changes"), "Two rooms are still open.");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(sent).toEqual([["1", { progressPct: 45, reason: "Two rooms are still open." }]]));
        expect(await screen.findByText("HVAC is now at 45%")).toBeInTheDocument();
    });
});

describe("bringing a site's deadline forward in its details", () => {
    it("names the work types that end after it, and moves them with it when asked", async () => {
        const sent: Record<string, unknown>[] = [];
        // the lobby was captured before projects had codes, which this form asks for
        const lobby = { ...site.project, projectCode: "ID26Q2001", buildingCode: "ATL", type: null, areaM2: null };
        const message = "These end after the site's new deadline: Furniture (27 Dec 2026). Move them to it too, or change their deadlines first.";
        renderApp("/execution/projects/7", withPermissions(karim, { grant: [P.PROJECT_EDIT] }),
            http.put("/api/projects/:id", async ({ request }) => {
                const body = (await request.json()) as Record<string, unknown>;
                sent.push(body);
                return body.moveWorkItems ? HttpResponse.json(lobby)
                    : HttpResponse.json({ type: "business_rule", code: "work_items_past_deadline", message, errors: null }, { status: 422 });
            }),
            http.get("/api/projects/:id", () => HttpResponse.json(lobby)),
            ...siteHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Edit details" }));
        const dialog = await screen.findByRole("dialog", { name: "Edit project details" });
        await setDate(within(dialog).getByLabelText("Target completion"), "2026-12-01");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        expect(await within(dialog).findByText(message)).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Move them too" }));
        await waitFor(() => expect(sent).toHaveLength(2));
        expect(sent[0]).not.toHaveProperty("moveWorkItems");
        expect(sent[1]).toMatchObject({ targetDate: "2026-12-01", moveWorkItems: true });
    });
});

describe("the work types in Execution's Settings", () => {
    it("are under Projects for whoever follows the sites' progress, archived ones asked for too", async () => {
        const asked: string[] = [];
        renderApp("/execution/settings?section=projects", karim,
            http.get("/api/work-types", ({ request }) => {
                asked.push(new URL(request.url).search);
                return HttpResponse.json([...siteProgress.workTypes, { id: 6, name: "Marble", position: 6, archived: true, inUse: true }]);
            }),
            ...settingsHandlers);
        expect(await screen.findByText("Glass and doors")).toBeInTheDocument();
        expect(screen.getByText("Marble")).toBeInTheDocument();
        expect(screen.getByText("No site has it yet.")).toBeInTheDocument();
        expect(asked[0]).toBe("?includeArchived=true");
    });

    it("are added through the API, which says when a name is taken", async () => {
        const sent: unknown[] = [];
        renderApp("/execution/settings?section=projects", karim,
            http.post("/api/work-types", async ({ request }) => {
                sent.push(await request.json());
                return HttpResponse.json({ type: "conflict", code: "work_type_taken", message: "There is already a work type with this name." }, { status: 409 });
            }),
            ...settingsHandlers);
        await screen.findByText("Glass and doors");
        await userEvent.click(screen.getByRole("button", { name: "Add type" }));
        await userEvent.type(screen.getByLabelText("Type name"), "Paint");
        await userEvent.click(screen.getByRole("button", { name: "Add" }));
        expect(await screen.findByText("There is already a work type with this name.")).toBeInTheDocument();
        expect(sent).toEqual([{ name: "Paint" }]);
    });

    it("aren't there without site_progress:manage, nor in Design's", async () => {
        renderApp("/execution/settings?section=projects", withPermissions(karim, { revoke: [P.SITE_PROGRESS_MANAGE] }), ...settingsHandlers);
        expect(await screen.findByRole("switch", { name: "Archive completed projects automatically" })).toBeInTheDocument();
        expect(screen.queryByText("Work types")).not.toBeInTheDocument();
    });
});
