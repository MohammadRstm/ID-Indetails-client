import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Schemas } from "@/api/types";
import { settingsHandlers } from "@/test/fixtures/settings";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

type Year = Schemas["CompanyCashYearResponse"];

/** The cash book API over 2027 in memory, keeping each write. */
function cashApi() {
    const calls: { call: string; body?: unknown }[] = [];
    const year: Year = { year: 2027, firstYear: 2027, opening: null, openingSet: false, reason: null, setBy: null, setAt: null, lastClosing: null, adjustments: [] };
    const handlers = [
        http.get("/api/company/cash/:year", () => HttpResponse.json(year)),
        http.put("/api/company/cash/:year/opening", async ({ request }) => {
            const body = (await request.json()) as { amount: number; reason: string };
            calls.push({ call: "PUT opening", body });
            Object.assign(year, { opening: body.amount, openingSet: true, reason: body.reason, setBy: "Rana", setAt: "2027-03-15T10:00:00Z" });
            return HttpResponse.json(year);
        }),
        http.post("/api/company/cash/adjustments", async ({ request }) => {
            const body = (await request.json()) as { day: string; amount: number; reason: string };
            calls.push({ call: "POST adjustment", body });
            year.adjustments = [...year.adjustments, { id: 7, ...body, by: "Rana" }];
            return HttpResponse.json(year, { status: 201 });
        }),
    ];
    return { calls, handlers };
}

const page = "/design/settings?section=finance";

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-03-15T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("the company's cash book in Settings › Finance", () => {
    it("sets the first year's opening, owing, and asks why before saving", async () => {
        const api = cashApi();
        renderApp(page, personas.superAdmin, ...api.handlers, ...settingsHandlers);
        expect(await screen.findByText("Company cash")).toBeInTheDocument();
        expect(await screen.findByText(/Not set yet/)).toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "Set" }));
        await userEvent.click(screen.getByRole("tab", { name: "Owing" }));
        await userEvent.type(screen.getAllByLabelText("Amount")[0], "24819");
        await userEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(screen.getByText("Say why.")).toBeInTheDocument();
        expect(api.calls).toEqual([]);

        await userEvent.type(screen.getAllByLabelText("Why")[0], "2026's closing balance");
        await userEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(api.calls).toContainEqual({ call: "PUT opening", body: { amount: -24819, reason: "2026's closing balance" } }));
        expect(await screen.findByText(/Set by Rana/)).toBeInTheDocument();
    });

    it("records money taken out, dated today, with its reason", async () => {
        const api = cashApi();
        renderApp(page, personas.superAdmin, ...api.handlers, ...settingsHandlers);
        await screen.findByText("Money put in or taken out");
        await userEvent.click(screen.getByRole("tab", { name: "Taken out" }));
        const amounts = screen.getAllByLabelText("Amount");
        await userEvent.type(amounts[amounts.length - 1], "500");
        await userEvent.click(screen.getByRole("button", { name: "Record" }));
        expect(screen.getByText("Say why.")).toBeInTheDocument();

        await userEvent.type(screen.getAllByLabelText("Why").at(-1)!, "Moved to the savings account");
        await userEvent.click(screen.getByRole("button", { name: "Record" }));
        await waitFor(() => expect(api.calls).toContainEqual({ call: "POST adjustment", body: { day: "2027-03-15", amount: -500, reason: "Moved to the savings account" } }));
        expect(await screen.findByText("Moved to the savings account")).toBeInTheDocument();
    });

    it("isn't shown to someone who doesn't see the company's money", async () => {
        renderApp(page, personas.designAdmin, ...settingsHandlers);
        await screen.findByRole("navigation", { name: "Settings" });
        expect(screen.queryByText("Company cash")).not.toBeInTheDocument();
    });
});
