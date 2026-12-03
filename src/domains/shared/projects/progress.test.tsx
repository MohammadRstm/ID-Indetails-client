import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { fixtures, projectHandlers } from "@/test/fixtures";
import { MONEY_AND_HIRING, personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

const admin = withPermissions(personas.designAdmin, { grant: MONEY_AND_HIRING });
const project = fixtures.project;

const openProgress = async (...handlers: Parameters<typeof renderApp>[2][]) => {
    renderApp(`/design/projects/${project.id}`, admin, ...handlers, ...projectHandlers);
    await userEvent.click(await screen.findByRole("button", { name: "More actions" }));
    await userEvent.click(screen.getByRole("button", { name: "Progress" }));
    return screen.findByRole("dialog", { name: "Progress" });
};

describe("a project's progress set by hand", () => {
    it("takes a whole percentage from 0 to 100 and sends it", async () => {
        const sent: unknown[] = [];
        const dialog = await openProgress(http.put("/api/projects/:id/progress", async ({ request }) => {
            sent.push(await request.json());
            return HttpResponse.json({ ...project, progressPct: 40, progressSetAt: "2026-12-01T10:00:00Z", progressSetBy: { id: 2, name: "Nadia Khoury" } });
        }));
        expect(within(dialog).getByText(/Now it follows the requirements/)).toBeInTheDocument();
        expect(within(dialog).queryByRole("button", { name: "Back to automatic" })).toBeNull();

        const field = within(dialog).getByRole("textbox", { name: "Progress" });
        await userEvent.clear(field);
        expect(within(dialog).getByText("Enter a percentage from 0 to 100.")).toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: "Set progress" })).toBeDisabled();
        await userEvent.type(field, "40");
        await userEvent.click(within(dialog).getByRole("button", { name: "Set progress" }));
        await waitFor(() => expect(sent).toEqual([{ progressPct: 40 }]));
    });

    it("says who set it by hand, and goes back to automatic", async () => {
        const sent: unknown[] = [];
        const byHand = { ...project, progressPct: 65, progressSetAt: "2026-11-30T10:00:00Z", progressSetBy: { id: 1, name: "Rana Saab" } };
        const dialog = await openProgress(
            http.get(`/api/projects/${project.id}`, () => HttpResponse.json(byHand)),
            http.put("/api/projects/:id/progress", async ({ request }) => {
                sent.push(await request.json());
                return HttpResponse.json({ ...project, progressSetAt: null, progressSetBy: null });
            }));
        expect(within(dialog).getByText(/Set by hand by Rana Saab on Nov 30, 2026/)).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Back to automatic" }));
        await waitFor(() => expect(sent).toEqual([{ progressPct: null }]));
    });
});
