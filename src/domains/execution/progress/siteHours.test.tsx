import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P } from "@/app/permissions/codes";
import { entryBody } from "@/domains/design/work/workApi";
import { mySitesHandler, siteHours } from "@/test/fixtures/siteHours";
import { siteHandlers } from "@/test/fixtures/site";
import { work, workHandlers } from "@/test/fixtures/work";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

const jad = personas.hybridEmployee;
const karim = personas.executionAdmin;
const lobby = siteHours.entry.project.title;

// Monday 28 September 2026, 7 PM in Beirut: the work fixtures' day
beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-28T16:00:00Z"));
});
afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
});

/** The Log work window once its form is there: while the day loads, another dialog holds its place. */
const logWindow = async () => (await screen.findByLabelText("What did you work on?")).closest("[role=dialog]") as HTMLElement;
/** Saves of new entries, keeping what was sent. */
function logs() {
    const sent: Record<string, unknown>[] = [];
    const handler = http.post("/api/work-entries", async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        sent.push(body);
        return HttpResponse.json({ ...siteHours.entry, id: 900 + sent.length, startedAt: body.startedAt, endedAt: body.endedAt });
    });
    return { sent, handler };
}
async function pick(dialog: HTMLElement, field: string, option: string | RegExp) {
    await userEvent.click(within(dialog).getByLabelText(field));
    await userEvent.click(await screen.findByRole("option", { name: option }));
}

describe("logging work on a site", () => {
    it("asks where the work was, then for the site, the work type and how much of it is done", async () => {
        const { sent, handler } = logs();
        renderApp("/design/log-hours", jad, handler, mySitesHandler, ...siteHandlers, ...workHandlers);
        await userEvent.click((await screen.findAllByRole("button", { name: "Log work" }))[0]);
        const dialog = await logWindow();
        // Design first, as it always was
        expect(within(dialog).getByRole("tab", { name: "Design" })).toHaveAttribute("aria-selected", "true");
        expect(within(dialog).queryByLabelText("Work type")).not.toBeInTheDocument();

        await userEvent.click(within(dialog).getByRole("tab", { name: "Execution" }));
        expect(within(dialog).getByLabelText("Site")).toHaveTextContent(lobby);
        // a site whose work types nobody picked takes no hours
        await userEvent.click(within(dialog).getByLabelText("Site"));
        expect(await screen.findByRole("option", { name: new RegExp(lobby) })).toBeInTheDocument();
        expect(screen.queryByRole("option", { name: /Dbayeh offices/ })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole("option", { name: new RegExp(lobby) }));

        // both fields are needed, and each says so under itself
        await userEvent.type(within(dialog).getByLabelText("What did you work on?"), "Second coat");
        await userEvent.click(within(dialog).getByRole("button", { name: /^Log \d/ }));
        expect(within(dialog).getByText("Pick the work type.")).toBeInTheDocument();
        expect(within(dialog).getByText("Enter a percentage from 0 to 100.")).toBeInTheDocument();
        expect(sent).toHaveLength(0);

        // the percentage starts where the work is now, and a lower one is worth a second look
        await pick(dialog, "Work type", "Paint");
        expect(within(dialog).getByLabelText("Percentage")).toHaveValue("52");
        await userEvent.clear(within(dialog).getByLabelText("Percentage"));
        await userEvent.type(within(dialog).getByLabelText("Percentage"), "45");
        expect(within(dialog).getByText("That is lower than the 52% it is at now. Save it if that's right.")).toBeInTheDocument();

        await userEvent.click(within(dialog).getByRole("button", { name: /^Log \d/ }));
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0]).toMatchObject({ projectId: 7, workItemId: 2, progressPct: 45, description: "Second coat" });
    });

    it("sends neither field for a Design project, and asks nothing new of someone who works in Design only", async () => {
        const { sent, handler } = logs();
        const asked: string[] = [];
        renderApp("/design/log-hours", personas.designEmployee, handler,
            http.get("/api/me/projects", ({ request }) => { asked.push(new URL(request.url).search); return undefined; }),
            ...workHandlers);
        await userEvent.click((await screen.findAllByRole("button", { name: "Log work" }))[0]);
        const dialog = await logWindow();
        await userEvent.type(within(dialog).getByLabelText("What did you work on?"), "Elevations");
        expect(within(dialog).queryByText("Where was the work?")).not.toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: /^Log \d/ }));
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0]).toMatchObject({ projectId: work.myProjects[0].id, workItemId: null, progressPct: null });
        expect(asked.filter((a) => a.includes("execution"))).toEqual([]);
    });

    it("opens on the site from its own page, and site staff have no such button", async () => {
        const first = renderApp("/execution/projects/7", jad, mySitesHandler, ...siteHandlers, ...workHandlers);
        // the sidebar's, and the site's own once it is known to take hours
        await waitFor(() => expect(screen.getAllByRole("button", { name: "Log work" })).toHaveLength(2));
        await userEvent.click(screen.getAllByRole("button", { name: "Log work" })[1]);
        const dialog = await logWindow();
        expect(within(dialog).getByRole("tab", { name: "Execution" })).toHaveAttribute("aria-selected", "true");
        expect(within(dialog).getByLabelText("Site")).toHaveTextContent(lobby);
        first.unmount();

        renderApp("/execution/projects/7", personas.executionEmployee, ...siteHandlers);
        expect(await screen.findByRole("heading", { name: new RegExp(lobby) })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Log work" })).not.toBeInTheDocument();
    });

    it("shows the work type and percentage on the entry, and edits them", async () => {
        const sent: unknown[] = [];
        renderApp("/design/my-work", jad,
            http.get("/api/me/work-entries", () => HttpResponse.json({ ...work.entries, items: [siteHours.entry], totalCount: 1 })),
            http.put("/api/work-entries/:id", async ({ request }) => { sent.push(await request.json()); return HttpResponse.json(siteHours.entry); }),
            mySitesHandler, ...siteHandlers, ...workHandlers);
        expect(await screen.findByText("Paint · 45%")).toBeInTheDocument();
        await userEvent.click(screen.getAllByRole("button", { name: "Entry actions" })[0]);
        await userEvent.click(await screen.findByRole("button", { name: "Edit entry" }));
        const dialog = await logWindow();
        expect(dialog).toHaveAccessibleName("Edit work entry");
        expect(within(dialog).getByRole("tab", { name: "Execution" })).toHaveAttribute("aria-selected", "true");
        await waitFor(() => expect(within(dialog).getByLabelText("Work type")).toHaveTextContent("Paint"));
        expect(within(dialog).getByLabelText("Percentage")).toHaveValue("45");
        await userEvent.clear(within(dialog).getByLabelText("Percentage"));
        await userEvent.type(within(dialog).getByLabelText("Percentage"), "60");
        await userEvent.click(within(dialog).getByRole("button", { name: /^Save changes/ }));
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0]).toMatchObject({ projectId: 7, workItemId: 2, progressPct: 60 });
    });

    it("keeps both fields when an entry is only moved, or put back by Undo", () => {
        expect(entryBody(siteHours.entry)).toMatchObject({ projectId: 7, workItemId: 2, progressPct: 45 });
    });
});

describe("the hours on a site", () => {
    const page = "/execution/projects/7?tab=timeline";
    const answers = [
        http.get("/api/projects/:id/work", () => HttpResponse.json(siteHours.work)),
        http.get("/api/projects/:id/work/people/:userId", () => HttpResponse.json(siteHours.contributor)),
    ];

    it("are listed by person for an Execution admin, who opens what they logged and their profile on this side", async () => {
        renderApp(page, karim, ...answers, ...siteHandlers);
        const table = await screen.findByRole("table", { name: "Hours on this site" });
        const row = within(table).getByText("Jad Test").closest("tr") as HTMLElement;
        expect(row).toHaveTextContent("1h 00m");
        expect(row).toHaveTextContent("100%");
        await userEvent.click(row);
        expect(await screen.findByText("Second coat in the lift hall")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Open full profile" }));
        await waitFor(() => expect(window.location.pathname).toBe("/execution/people/10"));
    });

    it("say so when nobody logged any", async () => {
        renderApp(page, karim, ...siteHandlers);
        expect(await screen.findByText("No hours logged on this site yet")).toBeInTheDocument();
    });

    it("are never asked for, or shown, for an employee or an admin without the permission", async () => {
        for (const viewer of [jad, personas.executionEmployee, withPermissions(karim, { revoke: [P.SITE_HOURS_VIEW] })]) {
            const asked: string[] = [];
            const view = renderApp(page, viewer,
                http.get("/api/projects/:id/work", () => { asked.push("work"); return HttpResponse.json(siteHours.work); }),
                mySitesHandler, ...siteHandlers);
            expect(await screen.findByText("Progress by work type")).toBeInTheDocument();
            expect(await screen.findByRole("button", { name: /^HVAC/ })).toBeInTheDocument();
            expect(screen.queryByText("Hours on this site")).not.toBeInTheDocument();
            expect(asked).toEqual([]);
            view.unmount();
        }
    });
});
