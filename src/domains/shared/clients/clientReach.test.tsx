import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fixtures, projectHandlers } from "@/test/fixtures";
import { MONEY_AND_HIRING, personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

const admin = withPermissions(personas.designAdmin, { grant: MONEY_AND_HIRING });
const client = { ...fixtures.client, countryCode: "AE", source: "instagram" as const };
const check = http.post("/api/clients/check", () => HttpResponse.json({ nameTaken: false, contactTakenBy: null }));

async function pick(scope: HTMLElement, label: string, option: string) {
    await userEvent.click(within(scope).getByLabelText(label));
    await userEvent.click(await screen.findByRole("option", { name: option }));
}

describe("where a client lives and how they found the company", () => {
    it("sends both with a new client", async () => {
        const created: unknown[] = [];
        renderApp("/design/clients", admin, check,
            http.post("/api/clients", async ({ request }) => { created.push(await request.json()); return HttpResponse.json({ ...client, id: 77 }, { status: 201 }); }),
            ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: /add client/i }));
        const dialog = await screen.findByRole("dialog", { name: "Add client" });
        await userEvent.type(within(dialog).getByLabelText("Full name"), "Rania Khoury");
        await userEvent.type(within(dialog).getByLabelText("Email address"), "rania@mail.test");
        await pick(dialog, "Lives in", "Lebanon");
        await pick(dialog, "How they found us", "Walk-in");
        await userEvent.click(within(dialog).getByRole("button", { name: "Add client" }));
        await waitFor(() => expect(created).toEqual([expect.objectContaining({ countryCode: "LB", source: "walk_in" })]));
    });

    it("sends neither, as null, when they are left empty", async () => {
        const created: unknown[] = [];
        renderApp("/design/clients", admin, check,
            http.post("/api/clients", async ({ request }) => { created.push(await request.json()); return HttpResponse.json({ ...client, id: 78 }, { status: 201 }); }),
            ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: /add client/i }));
        const dialog = await screen.findByRole("dialog", { name: "Add client" });
        await userEvent.type(within(dialog).getByLabelText("Full name"), "Omar Saad");
        await userEvent.type(within(dialog).getByLabelText("Email address"), "omar@mail.test");
        await userEvent.click(within(dialog).getByRole("button", { name: "Add client" }));
        await waitFor(() => expect(created).toEqual([expect.objectContaining({ countryCode: null, source: null })]));
    });

    it("shows both on the client's page", async () => {
        renderApp(`/design/clients/${client.id}`, admin, http.get(`/api/clients/${client.id}`, () => HttpResponse.json(client)), ...projectHandlers);
        expect(await screen.findByText("United Arab Emirates")).toBeInTheDocument();
        expect(screen.getByText(/Found us through/)).toHaveTextContent("Found us through Instagram");
    });

    it("sends the client's own values back on an edit, since the API replaces every field", async () => {
        const saved: unknown[] = [];
        renderApp(`/design/clients/${client.id}`, admin, check,
            http.get(`/api/clients/${client.id}`, () => HttpResponse.json(client)),
            http.put(`/api/clients/${client.id}`, async ({ request }) => { saved.push(await request.json()); return HttpResponse.json(client); }),
            ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: /edit/i }));
        const dialog = await screen.findByRole("dialog", { name: "Edit client" });
        expect(within(dialog).getByLabelText("Lives in")).toHaveTextContent("United Arab Emirates");
        expect(within(dialog).getByLabelText("How they found us")).toHaveTextContent("Instagram");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save client" }));
        await waitFor(() => expect(saved).toEqual([expect.objectContaining({ countryCode: "AE", source: "instagram" })]));
    });

    it("clears them on an edit when they are set to none", async () => {
        const saved: unknown[] = [];
        renderApp(`/design/clients/${client.id}`, admin, check,
            http.get(`/api/clients/${client.id}`, () => HttpResponse.json(client)),
            http.put(`/api/clients/${client.id}`, async ({ request }) => { saved.push(await request.json()); return HttpResponse.json(client); }),
            ...projectHandlers);
        await userEvent.click(await screen.findByRole("button", { name: /edit/i }));
        const dialog = await screen.findByRole("dialog", { name: "Edit client" });
        await pick(dialog, "Lives in", "Not set");
        await pick(dialog, "How they found us", "Not known");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save client" }));
        await waitFor(() => expect(saved).toEqual([expect.objectContaining({ countryCode: null, source: null })]));
    });
});
