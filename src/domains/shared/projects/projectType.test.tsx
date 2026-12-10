import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixtures, projectHandlers } from "@/test/fixtures";
import { site, siteHandlers } from "@/test/fixtures/site";
import { MONEY_AND_HIRING, personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

const admin = withPermissions(personas.designAdmin, { grant: MONEY_AND_HIRING });

/** Picks an option of the select a label names. */
async function pick(scope: HTMLElement, label: string, option: string) {
    await userEvent.click(within(scope).getByLabelText(label));
    await userEvent.click(await screen.findByRole("option", { name: option }));
}

describe("a new project's type and area", () => {
    it("sends the type picked and the area typed in", async () => {
        const bodies: Record<string, unknown>[] = [];
        renderApp(`/execution/projects?new=1&client=${fixtures.client.id}`, personas.superAdmin,
            http.post("/api/projects", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ ...fixtures.project, id: 78, title: "Harbour villa" }, { status: 201 });
            }),
            ...siteHandlers, ...projectHandlers);
        const dialog = await screen.findByRole("dialog", { name: "New project" });
        await userEvent.type(within(dialog).getByLabelText("Project name"), "Harbour villa");
        await pick(dialog, "Building type", "Villa");
        await userEvent.type(within(dialog).getByLabelText("Area (m²)"), "1250.5");
        expect(within(dialog).getByLabelText("Area (m²)")).toHaveValue("1,250.5");
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ projectTypeId: 1, areaM2: 1250.5 })]));
        await screen.findByRole("heading", { name: site.project.title });
    });

    it("sends neither when they are left empty", async () => {
        const bodies: Record<string, unknown>[] = [];
        renderApp(`/execution/projects?new=1&client=${fixtures.client.id}`, personas.superAdmin,
            http.post("/api/projects", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json({ ...fixtures.project, id: 79 }, { status: 201 });
            }),
            ...siteHandlers, ...projectHandlers);
        const dialog = await screen.findByRole("dialog", { name: "New project" });
        await userEvent.type(within(dialog).getByLabelText("Project name"), "Lobby works");
        await userEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ projectTypeId: null, areaM2: null })]));
    });
});

describe("a project's type and area in its details", () => {
    // Wednesday 30 September 2026, noon in Beirut
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-09-30T09:00:00Z"));
    });
    afterEach(() => vi.useRealTimers());

    const typed = { ...fixtures.project, type: { id: 1, name: "Villa" }, areaM2: 450 };

    async function openDetails(project: typeof typed, bodies: Record<string, unknown>[]) {
        renderApp("/design/projects/1", admin,
            http.get("/api/projects/1", () => HttpResponse.json(project)),
            http.put("/api/projects/1", async ({ request }) => {
                bodies.push((await request.json()) as Record<string, unknown>);
                return HttpResponse.json(project);
            }),
            ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
        await userEvent.click(screen.getByRole("button", { name: "Edit details" }));
        return screen.findByRole("dialog", { name: "Edit project details" });
    }

    it("shows them in the project's details", async () => {
        renderApp("/design/projects/1?about=1", admin, http.get("/api/projects/1", () => HttpResponse.json(typed)), ...projectHandlers);
        const type = (await screen.findByText("Building type", { selector: "dt" })).closest(".pd-fact") as HTMLElement;
        expect(type).toHaveTextContent("Villa");
        expect((screen.getByText("Area", { selector: "dt" }).closest(".pd-fact") as HTMLElement)).toHaveTextContent("450 m²");
    });

    it("starts from the project's own, and sends a changed type", async () => {
        const bodies: Record<string, unknown>[] = [];
        const dialog = await openDetails(typed, bodies);
        expect(within(dialog).getByLabelText("Building type")).toHaveTextContent("Villa");
        expect(within(dialog).getByLabelText("Area (m²)")).toHaveValue("450");
        await pick(dialog, "Building type", "Apartment");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ projectTypeId: 3, areaM2: 450 })]));
    });

    it("clears them with 0 when they are emptied", async () => {
        const bodies: Record<string, unknown>[] = [];
        const dialog = await openDetails(typed, bodies);
        await pick(dialog, "Building type", "No type");
        await userEvent.clear(within(dialog).getByLabelText("Area (m²)"));
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ projectTypeId: 0, areaM2: 0 })]));
    });

    it("keeps offering a type archived since, as the project's own", async () => {
        const bodies: Record<string, unknown>[] = [];
        const dialog = await openDetails({ ...typed, type: { id: 40, name: "Chalet" } }, bodies);
        expect(within(dialog).getByLabelText("Building type")).toHaveTextContent("Chalet");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(bodies).toEqual([expect.objectContaining({ projectTypeId: 40 })]));
    });
});
