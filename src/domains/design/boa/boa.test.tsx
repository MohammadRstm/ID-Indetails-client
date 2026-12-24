import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { downloadFile } from "@/api/download";
import { projectWork, projectWorkHandlers } from "@/test/fixtures/project";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import type { Boa, BoaEntry } from "./boaApi";

vi.mock("@/api/download", async (original) => ({ ...(await original<typeof import("@/api/download")>()), downloadFile: vi.fn(async () => undefined) }));

const project = projectWork.project;
const path = `/design/projects/${project.id}?tab=boa`;
const rana = personas.superAdmin;

const entry = (id: number, date: string, fields: Partial<BoaEntry> = {}): BoaEntry => ({
    id, date, receipts: null, submissions: null, minutes: null, clientComments: null, outsideScope: false,
    createdAt: "2026-09-01T09:00:00Z", updatedAt: null, updatedBy: "Rana Haddad", ...fields,
});

const boa = (entries: BoaEntry[]): Boa => ({
    entries,
    receipts: entries.filter((e) => e.receipts).length,
    submissions: entries.filter((e) => e.submissions).length,
    meetings: entries.filter((e) => e.minutes).length,
    outsideScope: entries.filter((e) => e.outsideScope).length,
});

const rows = [
    entry(1, "2026-08-24", { receipts: "Request to add a server room\non the ground floor", outsideScope: true }),
    entry(2, "2026-08-27", { submissions: "Update of the ground floor plan" }),
    entry(3, "2026-09-03", { minutes: "Coordination meeting", clientComments: "Approved option 2" }),
];

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-30T09:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const table = async () => screen.findByRole("table");

describe("a Design project's CPM tab", () => {
    it("lists the rows by day under their months, those outside the scope marked", async () => {
        renderApp(path, rana, http.get("/api/projects/:id/boa", () => HttpResponse.json(boa(rows))), ...projectWorkHandlers);
        const grid = await table();
        expect(screen.getByRole("tab", { name: "CPM" })).toBeInTheDocument();
        expect(screen.getByText("Construction Progress Monitoring (CPM)")).toBeInTheDocument();
        expect(within(grid).getByText("August 2026")).toBeInTheDocument();
        expect(within(grid).getByText("September 2026")).toBeInTheDocument();
        expect(within(grid).getByText(/Request to add a server room/)).toBeInTheDocument();
        expect(within(grid).getByText("Outside scope")).toBeInTheDocument();
        expect(screen.getByText(/1 receipt · 1 submission · 1 meeting · 1 outside the agreed scope/)).toBeInTheDocument();
    });

    it("adds a row, which needs at least one text", async () => {
        const sent: unknown[] = [];
        renderApp(path, rana,
            http.get("/api/projects/:id/boa", () => HttpResponse.json(boa(rows))),
            http.post("/api/projects/:id/boa", async ({ request }) => {
                sent.push(await request.json());
                return HttpResponse.json(entry(9, "2026-09-30", { receipts: "Change the façade louvers" }), { status: 201 });
            }),
            ...projectWorkHandlers);
        await table();
        await userEvent.click(screen.getByRole("button", { name: "Add row" }));
        expect(screen.getByText("Write at least one of receipts, submissions, minutes or client comments.")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();

        await userEvent.type(screen.getByLabelText("Receipts"), "Change the façade louvers");
        await userEvent.click(screen.getByRole("switch", { name: "Outside the agreed scope" }));
        await userEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(sent).toEqual([{
            date: "2026-09-30", receipts: "Change the façade louvers", submissions: "", minutes: "", clientComments: "", outsideScope: true,
        }]));
    });

    it("goes from field to field with Enter, saves on Save and opens the next row on the same day", async () => {
        const sent: { date: string; receipts: string; submissions: string }[] = [];
        renderApp(path, rana,
            http.get("/api/projects/:id/boa", () => HttpResponse.json(boa(rows))),
            http.post("/api/projects/:id/boa", async ({ request }) => {
                const body = await request.json() as (typeof sent)[number];
                sent.push(body);
                return HttpResponse.json(entry(10 + sent.length, body.date, { receipts: body.receipts }), { status: 201 });
            }),
            ...projectWorkHandlers);
        await table();
        await userEvent.click(screen.getByRole("button", { name: "Add row" }));
        const date = screen.getByLabelText("Date");
        await userEvent.clear(date);
        await userEvent.type(date, "2026-09-15{Enter}");
        expect(screen.getByLabelText("Receipts")).toHaveFocus();

        await userEvent.keyboard("New façade{Shift>}{Enter}{/Shift}louvers{Enter}");
        expect(screen.getByLabelText("Submissions")).toHaveFocus();
        await userEvent.keyboard("Plan rev 2{Enter}{Enter}{Enter}");
        expect(screen.getByRole("button", { name: "Save" })).toHaveFocus();
        await userEvent.keyboard("{Enter}");

        await waitFor(() => expect(sent).toEqual([expect.objectContaining({
            date: "2026-09-15", receipts: "New façade\nlouvers", submissions: "Plan rev 2",
        })]));
        // the next row is open, empty, on the same day
        await waitFor(() => expect(screen.getByLabelText("Receipts")).toHaveValue(""));
        expect(screen.getByLabelText("Date")).toHaveValue("Sep 15, 2026");
    });

    it("moves a row to another day", async () => {
        const sent: unknown[] = [];
        renderApp(path, rana,
            http.get("/api/projects/:id/boa", () => HttpResponse.json(boa(rows))),
            http.put("/api/projects/:id/boa/:entryId", async ({ request, params }) => {
                sent.push({ id: params.entryId, body: await request.json() });
                return HttpResponse.json(entry(2, "2026-08-20", { submissions: "Update of the ground floor plan" }));
            }),
            ...projectWorkHandlers);
        await table();
        await userEvent.click(screen.getByRole("button", { name: "Edit the row of Aug 27, 2026" }));
        const date = screen.getByLabelText("Date");
        await userEvent.clear(date);
        await userEvent.type(date, "2026-08-20{Enter}");
        await userEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(sent).toEqual([{
            id: "2", body: expect.objectContaining({ date: "2026-08-20", submissions: "Update of the ground floor plan" }),
        }]));
    });

    it("downloads as Excel or PDF, for the days chosen", async () => {
        vi.mocked(downloadFile).mockClear();
        renderApp(path, rana, http.get("/api/projects/:id/boa", () => HttpResponse.json(boa(rows))), ...projectWorkHandlers);
        await table();
        await userEvent.click(screen.getByRole("button", { name: "Excel" }));
        await waitFor(() => expect(downloadFile).toHaveBeenCalledWith(`/projects/${project.id}/boa/xlsx`, expect.stringMatching(/\.xlsx$/), {}));
        await userEvent.click(screen.getByRole("button", { name: "PDF" }));
        await waitFor(() => expect(downloadFile).toHaveBeenCalledWith(`/projects/${project.id}/boa/pdf`, expect.stringMatching(/\.pdf$/), {}));
    });

    it("is no tab for an admin without boa:manage", async () => {
        renderApp(`/design/projects/${project.id}`, personas.designAdmin, ...projectWorkHandlers);
        await screen.findAllByRole("tablist");
        expect(screen.queryByRole("tab", { name: "CPM" })).toBeNull();
    });
});
