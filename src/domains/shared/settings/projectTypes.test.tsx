import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { Schemas } from "@/api/types";
import { settingsHandlers } from "@/test/fixtures/settings";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

type ProjectType = Schemas["ProjectTypeResponse"];

const page = "/design/settings?section=types";
const start = (): ProjectType[] => [
    { id: 1, name: "Villa", position: 1, archived: false, inUse: true },
    { id: 2, name: "Apartment", position: 2, archived: false, inUse: false },
    { id: 3, name: "Hospitality", position: 3, archived: true, inUse: true },
];

/** The project types API over a list in memory, keeping each call's method, path and body. */
function typesApi(types: ProjectType[] = start()) {
    const calls: { call: string; body?: unknown }[] = [];
    const handlers = [
        http.get("/api/project-types", ({ request }) => {
            calls.push({ call: `GET ${new URL(request.url).search}` });
            return HttpResponse.json(types);
        }),
        http.post("/api/project-types", async ({ request }) => {
            const { name } = (await request.json()) as { name: string };
            calls.push({ call: "POST", body: { name } });
            if (types.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
                return HttpResponse.json({ type: "conflict", code: "project_type_taken", message: "A project type with this name already exists." }, { status: 409 });
            }
            const added = { id: 10, name, position: types.length + 1, archived: false, inUse: false };
            types.splice(types.filter((t) => !t.archived).length, 0, added);
            return HttpResponse.json(added, { status: 201 });
        }),
        http.put("/api/project-types/order", async ({ request }) => {
            const { ids } = (await request.json()) as { ids: number[] };
            calls.push({ call: "PUT order", body: { ids } });
            const rank = (t: ProjectType) => (t.archived ? ids.length + t.id : ids.indexOf(t.id));
            types.sort((a, b) => rank(a) - rank(b));
            return HttpResponse.json(types);
        }),
        http.put("/api/project-types/:id", async ({ request, params }) => {
            const { name } = (await request.json()) as { name: string };
            calls.push({ call: `PUT ${String(params.id)}`, body: { name } });
            const type = types.find((t) => t.id === +String(params.id))!;
            type.name = name;
            return HttpResponse.json(type);
        }),
        http.delete("/api/project-types/:id", ({ params }) => {
            calls.push({ call: `DELETE ${String(params.id)}` });
            const index = types.findIndex((t) => t.id === +String(params.id));
            if (types[index].inUse) {
                return HttpResponse.json({ type: "business_rule", code: "project_type_in_use", message: "Projects have this type, so it can't be deleted. Archive it instead." }, { status: 422 });
            }
            types.splice(index, 1);
            return new HttpResponse(null, { status: 204 });
        }),
        http.post("/api/project-types/:id/:action", ({ params }) => {
            calls.push({ call: `POST ${String(params.id)} ${String(params.action)}` });
            const type = types.find((t) => t.id === +String(params.id))!;
            type.archived = params.action === "archive";
            return HttpResponse.json(type);
        }),
    ];
    return { calls, handlers };
}

const rows = () => Array.from(document.querySelectorAll(".switch-row .grow > div:first-child"), (e) => e.textContent);

describe("the project types in Settings", () => {
    it("lists the types in order for a super admin, archived ones last", async () => {
        const api = typesApi();
        renderApp(page, personas.superAdmin, ...api.handlers, ...settingsHandlers);
        expect(await screen.findByText("Villa")).toBeInTheDocument();
        expect(rows()).toEqual(["Villa", "Apartment", "Hospitality"]);
        expect(screen.getByText("Archived: it can't be picked any more.")).toBeInTheDocument();
        expect(api.calls[0].call).toBe("GET ?includeArchived=true");
    });

    it("is for those who manage the company's settings: no section, and no request, for anyone else", async () => {
        const api = typesApi();
        renderApp(page, personas.designAdmin, ...api.handlers, ...settingsHandlers);
        const nav = await screen.findByRole("navigation", { name: "Settings" });
        expect(within(nav).queryByRole("button", { name: "Project types" })).not.toBeInTheDocument();
        expect(screen.queryByText("Villa")).not.toBeInTheDocument();
        expect(api.calls).toEqual([]);
    });

    it("adds a type, and shows the API's duplicate-name error next to the field", async () => {
        const api = typesApi();
        renderApp(page, personas.superAdmin, ...api.handlers, ...settingsHandlers);
        await userEvent.click(await screen.findByRole("button", { name: "Add type" }));
        const name = screen.getByLabelText("Type name");
        await userEvent.type(name, "villa");
        await userEvent.click(screen.getByRole("button", { name: "Add" }));
        expect(await screen.findByText("A project type with this name already exists.")).toBeInTheDocument();

        await userEvent.clear(name);
        await userEvent.type(name, "Landscape");
        await userEvent.click(screen.getByRole("button", { name: "Add" }));
        await waitFor(() => expect(api.calls).toContainEqual({ call: "POST", body: { name: "Landscape" } }));
        expect(await screen.findByText("Type added")).toBeInTheDocument();
        await waitFor(() => expect(rows()).toEqual(["Villa", "Apartment", "Landscape", "Hospitality"]));
    });

    it("renames a type in place", async () => {
        const api = typesApi();
        renderApp(page, personas.superAdmin, ...api.handlers, ...settingsHandlers);
        const row = (await screen.findByText("Apartment")).closest(".switch-row") as HTMLElement;
        await userEvent.click(within(row).getByRole("button", { name: "Rename" }));
        const name = within(row).getByLabelText("Type name");
        await userEvent.clear(name);
        await userEvent.type(name, "Apartment building");
        await userEvent.click(within(row).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(api.calls).toContainEqual({ call: "PUT 2", body: { name: "Apartment building" } }));
        expect(await screen.findByText("Type renamed")).toBeInTheDocument();
    });

    it("archives a type and restores an archived one", async () => {
        const api = typesApi();
        renderApp(page, personas.superAdmin, ...api.handlers, ...settingsHandlers);
        const villa = (await screen.findByText("Villa")).closest(".switch-row") as HTMLElement;
        await userEvent.click(within(villa).getByRole("button", { name: "Archive" }));
        await waitFor(() => expect(api.calls).toContainEqual({ call: "POST 1 archive" }));
        expect(await screen.findByText("Type archived")).toBeInTheDocument();

        const hospitality = screen.getByText("Hospitality").closest(".switch-row") as HTMLElement;
        await userEvent.click(within(hospitality).getByRole("button", { name: "Restore" }));
        await waitFor(() => expect(api.calls).toContainEqual({ call: "POST 3 restore" }));
        expect(await screen.findByText("Type restored")).toBeInTheDocument();
    });

    it("deletes a type no project has after asking, and offers only archiving for one in use", async () => {
        const api = typesApi();
        renderApp(page, personas.superAdmin, ...api.handlers, ...settingsHandlers);
        const villa = (await screen.findByText("Villa")).closest(".switch-row") as HTMLElement;
        expect(within(villa).queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();

        const apartment = screen.getByText("Apartment").closest(".switch-row") as HTMLElement;
        expect(within(apartment).getByText("No project has it yet.")).toBeInTheDocument();
        await userEvent.click(within(apartment).getByRole("button", { name: "Delete" }));
        expect(within(apartment).getByText("Delete Apartment for good?")).toBeInTheDocument();
        await userEvent.click(within(apartment).getByRole("button", { name: "Delete" }));
        await waitFor(() => expect(api.calls).toContainEqual({ call: "DELETE 2" }));
        await waitFor(() => expect(rows()).toEqual(["Villa", "Hospitality"]));
    });

    it("moves a type up, sending the whole order", async () => {
        const api = typesApi();
        renderApp(page, personas.superAdmin, ...api.handlers, ...settingsHandlers);
        await screen.findByText("Villa");
        expect(screen.getByRole("button", { name: "Move Villa up" })).toBeDisabled();
        expect(screen.queryByRole("button", { name: "Move Hospitality up" })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Move Apartment up" }));
        await waitFor(() => expect(api.calls).toContainEqual({ call: "PUT order", body: { ids: [2, 1] } }));
        await waitFor(() => expect(rows()).toEqual(["Apartment", "Villa", "Hospitality"]));
    });
});
