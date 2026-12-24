import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P } from "@/app/permissions/codes";
import { people, peopleHandlers } from "@/test/fixtures/people";
import { work, workHandlers } from "@/test/fixtures/work";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import type { RefusedHours } from "./refusalApi";

const rana = personas.superAdmin;
const sarah = personas.designEmployee;
// Yara's 3 to 5 PM on Tuesday 29 September
const log = people.entries.items[0];

const refusedHours = (change: Partial<RefusedHours> = {}): RefusedHours => ({
    id: 5, day: "2026-09-29", person: log.person, project: log.project, description: "Mood board", startedAt: "2026-09-29T14:00:00Z", endedAt: "2026-09-29T15:00:00Z",
    minutes: 60, logStartedAt: "2026-09-29T14:00:00Z", logEndedAt: "2026-09-29T15:00:00Z", reason: "You were on site that hour",
    refusedBy: { id: 1, name: "Rana Test" }, refusedAt: "2026-09-30T06:00:00Z", relogOpen: false, attachment: null, ...change,
});
const refusals = (...list: RefusedHours[]) => http.get("/api/work-entries/refusals", () => HttpResponse.json(list));

/** Only the asked day's entries, as the API gives them. */
const dayEntries = http.get("/api/work-entries", ({ request }) => {
    const from = new URL(request.url).searchParams.get("from");
    const items = people.entries.items.filter((e) => !from || e.startedAt.startsWith(from));
    return HttpResponse.json({ ...people.entries, items, totalCount: items.length });
});
const preview = http.post("/api/work-entries/refusals/preview", () => HttpResponse.json({
    day: "2026-09-29", refusedMinutes: 60, excuseGaveWay: false,
    before: { dayMinutes: 480, shortMinutes: 0, pay: 1000, currency: "USD" },
    after: { dayMinutes: 411, shortMinutes: 69, pay: 990, currency: "USD" },
}));

// Wednesday 30 September 2026, noon in Beirut
beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-30T09:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("Refusing hours from someone's profile", () => {
    async function openWindow() {
        await userEvent.click((await screen.findAllByRole("button", { name: "Refuse hours" }))[0]);
        const dialog = await screen.findByRole("dialog", { name: "Refuse hours" });
        const row = await within(dialog).findByRole("group", { name: /3:00 PM → 5:00 PM/ });
        return { dialog, row };
    }

    it("refuses part of a log with a reason, once its effect is shown", async () => {
        const sent: unknown[] = [];
        renderApp("/design/people/9", rana, dayEntries, preview,
            http.post("/api/work-entries/refusals", async ({ request }) => { sent.push(await request.json()); return HttpResponse.json([refusedHours()], { status: 201 }); }),
            ...peopleHandlers);
        const { dialog, row } = await openWindow();
        await userEvent.click(within(row).getByRole("tab", { name: "Refuse part" }));
        expect(within(row).getByLabelText("Refuse from")).toHaveValue("4:00 PM");

        const effect = await within(dialog).findByRole("table", { name: "What this changes" });
        expect(within(effect).getByText("6h 51m")).toBeInTheDocument();
        expect(within(effect).getByText("Pay for September 2026")).toBeInTheDocument();

        // no reason yet: it says so, and nothing is sent
        await userEvent.click(within(dialog).getByRole("button", { name: "Refuse 1h 00m" }));
        expect(within(dialog).getByText("Say why, so they know what was wrong.")).toBeInTheDocument();
        expect(sent).toEqual([]);

        await userEvent.type(within(dialog).getByLabelText("Reason"), "You were on site that hour");
        await userEvent.click(within(dialog).getByRole("checkbox", { name: /Let them log this time again/ }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Refuse 1h 00m" }));
        await waitFor(() => expect(sent).toEqual([{
            userId: 9, reason: "You were on site that hour", allowRelog: true,
            logs: [{ entryId: log.id, startedAt: log.startedAt, endedAt: log.endedAt, parts: [{ startedAt: "2026-09-29T13:00:00.000Z", endedAt: "2026-09-29T14:00:00.000Z" }] }],
        }]));
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Refuse hours" })).toBeNull());
    });

    it("says why the hours can't be refused", async () => {
        renderApp("/design/people/9", rana, dayEntries,
            http.post("/api/work-entries/refusals/preview", () => HttpResponse.json({ type: "business_rule", code: "month_closed", message: "September is closed." }, { status: 422 })),
            ...peopleHandlers);
        const { dialog, row } = await openWindow();
        await userEvent.click(within(row).getByRole("tab", { name: "Refuse all" }));
        expect(await within(dialog).findByText(/September is closed\./)).toBeInTheDocument();
    });

    it("leaves pay out when the API does", async () => {
        const hidden = { shortMinutes: 0, pay: null, currency: null };
        renderApp("/design/people/9", rana, dayEntries,
            http.post("/api/work-entries/refusals/preview", () => HttpResponse.json({
                day: "2026-09-29", refusedMinutes: 120, excuseGaveWay: true, before: { dayMinutes: 480, ...hidden }, after: { dayMinutes: 343, ...hidden },
            })),
            ...peopleHandlers);
        const { dialog, row } = await openWindow();
        await userEvent.click(within(row).getByRole("tab", { name: "Refuse all" }));
        expect(await within(dialog).findByText("Hours counted that day")).toBeInTheDocument();
        expect(within(dialog).queryByText(/^Pay for/)).toBeNull();
        expect(within(dialog).getByText(/Refusing hours doesn't bring it back/)).toBeInTheDocument();
    });

    it("isn't offered without work_entry:refuse, though the refused hours show", async () => {
        renderApp("/design/people/9", withPermissions(rana, { revoke: [P.WORK_ENTRY_REFUSE] }), refusals(refusedHours()), ...peopleHandlers);
        expect(await screen.findByText("Rana Test: You were on site that hour")).toBeInTheDocument();
        expect((await screen.findAllByText(log.description, { selector: ".work-day .entry-desc" })).length).toBeGreaterThan(0);
        expect(screen.queryByRole("button", { name: "Refuse hours" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Undo refusal" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Let them log it again" })).toBeNull();
    });

    it("undoes a refusal, and opens its day for logging again", async () => {
        const sent: unknown[] = [];
        renderApp("/design/people/9", rana, refusals(refusedHours()),
            http.post("/api/work-entries/refusals/open", async ({ request }) => { sent.push(await request.json()); return HttpResponse.json([refusedHours({ relogOpen: true })]); }),
            http.delete("/api/work-entries/refusals/:id", ({ params }) => { sent.push(`undo ${params.id}`); return new HttpResponse(null, { status: 204 }); }),
            ...peopleHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "Let them log it again" }));
        await waitFor(() => expect(sent).toEqual([{ userId: 9, day: "2026-09-29" }]));
        await userEvent.click(await screen.findByRole("button", { name: "Undo refusal" }));
        await waitFor(() => expect(sent).toContain("undo 5"));
    });
});

describe("Someone's own refused hours", () => {
    it("show on their day in My work, and on a card of their own when nothing else was logged", async () => {
        renderApp("/design/my-work", sarah,
            refusals(refusedHours(), refusedHours({ id: 6, day: "2026-09-26", description: "Weekend sketches", startedAt: "2026-09-26T07:00:00Z", endedAt: "2026-09-26T08:00:00Z", relogOpen: true })),
            ...workHandlers);
        const day = (await screen.findByText("Mood board")).closest(".day-card") as HTMLElement;
        expect(within(day).getByRole("heading", { name: "Yesterday" })).toBeInTheDocument();
        expect(within(day).getByText("Rana Test: You were on site that hour")).toBeInTheDocument();
        expect(within(day).getByText("It can't be logged again unless a super admin allows it.")).toBeInTheDocument();

        const alone = screen.getByText("Weekend sketches").closest(".day-card") as HTMLElement;
        expect(within(alone).getByText("You can log this time again.")).toBeInTheDocument();
        expect(alone.querySelectorAll(".entry")).toHaveLength(1);
    });

    it("are named in Log work, and their time can't be logged again", async () => {
        // Monday 28 September, 7 PM: 3:45 to 4:30 PM, in the gap between two entries, was refused
        vi.setSystemTime(new Date("2026-09-28T16:00:00Z"));
        const refused = refusedHours({ day: work.day.date, startedAt: "2026-09-28T12:45:00Z", endedAt: "2026-09-28T13:30:00Z", minutes: 45 });
        renderApp("/design/log-hours", sarah, http.get("/api/me/day", () => HttpResponse.json({ ...work.day, refused: [refused] })), ...workHandlers);
        await userEvent.click((await screen.findAllByRole("button", { name: "Log work" }))[0]);
        // the window is drawn anew once the day has loaded, so its note is waited for on the screen
        const note = await screen.findByText(/was refused: You were on site that hour/);
        const dialog = note.closest("[role=dialog]") as HTMLElement;
        const start = within(dialog).getByLabelText("Start time");
        await userEvent.clear(start);
        await userEvent.type(start, "3:45 PM");
        await userEvent.tab();
        expect(await within(dialog).findByText(/A super admin has to allow it before you can log it again\./)).toBeInTheDocument();
    });
});
