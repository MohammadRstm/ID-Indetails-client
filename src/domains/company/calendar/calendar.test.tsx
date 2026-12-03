import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { companyHandlers } from "@/test/fixtures/company";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { fmtDayDateY, fmtTime } from "@/shared/format/time";
import { shadeOf, type CalendarDay } from "./companyCalendarApi";

const rana = personas.superAdmin;

const year = {
    year: 2026,
    days: [
        { day: "2026-11-30", minutes: 120, people: 1 },
        { day: "2026-12-01", minutes: 960, people: 3 },
    ],
};

const tuesday: CalendarDay = {
    day: "2026-12-01",
    holiday: null,
    minutes: 960,
    departments: [
        { name: "Interior", minutes: 600, people: 2 },
        { name: null, minutes: 360, people: 1 },
    ],
    projects: [{
        id: 7, title: "Villa Kadmous", code: "ID26Q4001-VK", tint: null, minutes: 600,
        people: [{
            id: 12, name: "Maya Aoun", department: "Interior", minutes: 150,
            entries: [
                { id: 1, startedAt: "2026-12-01T07:00:00Z", endedAt: "2026-12-01T09:00:00Z", minutes: 120, description: "Kitchen plans" },
                { id: 2, startedAt: "2026-12-01T11:00:00Z", endedAt: "2026-12-01T11:30:00Z", minutes: 30, description: "" },
            ],
        }],
    }],
};

const handlers = [
    http.get("/api/company/calendar", () => HttpResponse.json(year)),
    http.get("/api/holidays", () => HttpResponse.json([{ id: 4, name: "Christmas", days: ["2026-12-25"] }])),
    http.get("/api/company/calendar/days/:day", () => HttpResponse.json(tuesday)),
    ...companyHandlers,
];

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    // Wednesday 2 December 2026, noon in Beirut
    vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("The company calendar", () => {
    it("shades each day by its hours against the busiest, and shows the holidays in red", async () => {
        renderApp("/company/calendar", rana, ...handlers);
        const busiest = await screen.findByRole("button", { name: `${fmtDayDateY("2026-12-01")}, 16h by 3 people` });
        expect(busiest).toHaveClass("lv4");
        expect(screen.getByRole("button", { name: `${fmtDayDateY("2026-11-30")}, 2h by 1 person` })).toHaveClass("lv1");
        expect(screen.getByRole("button", { name: `${fmtDayDateY("2026-12-25")}, Christmas, no hours` })).toHaveClass("holiday");
        expect(within(busiest.closest(".cc-year") as HTMLElement).getAllByRole("button", { name: /^Open / })).toHaveLength(12);
        expect(screen.getByText("Busiest day").parentElement).toHaveTextContent("16h");
    });

    it("opens a month on its own, with Add holiday for whoever sets the working time", async () => {
        renderApp("/company/calendar", rana, ...handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Open December" }));
        expect(await screen.findByRole("button", { name: "Add holiday" })).toBeInTheDocument();
        expect(screen.getByText("December 2026")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Christmas" })).toBeInTheDocument();
    });

    it("opens a day with its hours by department, project and person, each entry at its time", async () => {
        renderApp("/company/calendar?month=2026-12", rana, ...handlers);
        await userEvent.click(await screen.findByRole("button", { name: `${fmtDayDateY("2026-12-01")}, 16h by 3 people` }));
        const dialog = await screen.findByRole("dialog", { name: fmtDayDateY("2026-12-01") });
        expect(await within(dialog).findByText("16h by 3 people on 1 project")).toBeInTheDocument();
        expect(within(dialog).getByLabelText("Hours by department")).toHaveTextContent(/Interior10h2 people/);
        expect(within(dialog).getByLabelText("Hours by department")).toHaveTextContent(/No department6h1 person/);
        const project = within(dialog).getByRole("region", { name: "Villa Kadmous" });
        const row = within(project).getByRole("row", { name: /Maya Aoun/ });
        expect(row).toHaveTextContent("Interior");
        expect(row).toHaveTextContent(`${fmtTime("2026-12-01T07:00:00Z")}–${fmtTime("2026-12-01T09:00:00Z")}`);
        expect(row).toHaveTextContent("Kitchen plans");
        expect(row).toHaveTextContent("No description");
    });

});

describe("shadeOf", () => {
    it("is 0 without hours, and 1 to 4 by the share of the busiest day", () => {
        expect(shadeOf(0, 600)).toBe(0);
        expect(shadeOf(60, 600)).toBe(1);
        expect(shadeOf(300, 600)).toBe(2);
        expect(shadeOf(420, 600)).toBe(3);
        expect(shadeOf(600, 600)).toBe(4);
    });
});
