import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P } from "@/app/permissions/codes";
import { permissionsOf } from "@/app/permissions/permissions";
import type { FormFill } from "@/domains/shared/proton/formFill";
import { placeOf } from "@/domains/shared/proton/formPlaces";
import { site, siteHandlers } from "@/test/fixtures/site";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";

const karim = personas.executionAdmin;
// the ground labour is a view of the Overall expenses part of the Financials tab
const path = `/execution/projects/${site.project.id}?part=expenses&view=labour`;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-30T09:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const panel = async () => (await screen.findByText("Ground workers on site, counted day by day.")).closest(".panel") as HTMLElement;

describe("weekly labour", () => {
    it("opens on the latest week reported, with its days and total", async () => {
        renderApp(path, karim, ...siteHandlers);
        const p = await panel();
        expect(await within(p).findByLabelText("Workers on Sep 21")).toHaveValue("5");
        expect(within(p).getByLabelText("Week")).toHaveTextContent("Week of Sep 21, 2026 - $725");
        expect(within(p).getAllByRole("row")).toHaveLength(8);
        expect(within(p).getByText("Weekly total").closest("tr")).toHaveTextContent("$725");
        expect(within(p).getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    });

    it("opens the week Proton fills from the link it uses, though the expenses list is the part's first view", async () => {
        const fill = { form: "labour_week", id: null, labourWeek: { week: "2026-09-23", days: null, lumpSum: null } } as FormFill;
        const place = placeOf(fill, { id: site.project.id, domain: "execution" }, permissionsOf(karim), "execution");
        renderApp(place?.kind === "go" ? place.path : "", karim, ...siteHandlers);
        const p = await panel();
        expect(await within(p).findByLabelText("Workers on Sep 21")).toHaveValue("5");
    });

    it("fills a week not reported yet from the defaults, up to today", async () => {
        renderApp(path, karim, ...siteHandlers);
        const p = await panel();
        await userEvent.click(await within(p).findByLabelText("Week"));
        await userEvent.click(screen.getByRole("option", { name: "Week of Sep 28, 2026 - no report yet" }));
        expect(await within(p).findByLabelText("Workers on Sep 30")).toHaveValue("6");
        expect(within(p).queryByLabelText("Workers on Oct 1")).not.toBeInTheDocument();
        expect(within(p).getByText(/Filled in with the project's defaults - change any day/)).toBeInTheDocument();
        expect(within(p).getByRole("button", { name: "Submit week" })).toBeInTheDocument();
    });

    it("saves the week's days", async () => {
        const saved: unknown[] = [];
        renderApp(path, karim,
            http.put("/api/projects/:id/labour-weeks/:weekStart", async ({ request, params }) => { saved.push([params.weekStart, await request.json()]); return HttpResponse.json(site.labourWeek); }),
            ...siteHandlers);
        const p = await panel();
        const monday = await within(p).findByLabelText("Workers on Sep 21");
        await userEvent.clear(monday);
        await userEvent.type(monday, "7");
        const pay = within(p).getByLabelText("Pay per worker on Sep 26");
        await userEvent.clear(pay);
        await userEvent.type(pay, "27.5");
        expect(within(p).getByText("Weekly total").closest("tr")).toHaveTextContent("$785");
        await userEvent.click(within(p).getByRole("button", { name: "Save changes" }));
        await waitFor(() => expect(saved).toHaveLength(1));
        const [week, body] = saved[0] as [string, { days: { date: string; workers: number; dailyPay: number }[]; note: null }];
        expect(week).toBe("2026-09-21");
        expect(body.days[0]).toEqual({ date: "2026-09-21", workers: 7, dailyPay: 25 });
        expect(body.days[5]).toEqual({ date: "2026-09-26", workers: 4, dailyPay: 27.5 });
        expect(await screen.findByText("Updated week of Sep 21")).toBeInTheDocument();
    });

    it("walks the fields with Enter, from the defaults down to Submit", async () => {
        renderApp(path, karim, ...siteHandlers);
        const p = await panel();
        await userEvent.click(await within(p).findByLabelText("Pay per worker on Sep 26"));
        await userEvent.keyboard("{Enter}");
        expect(within(p).getByRole("button", { name: "Save changes" })).toHaveFocus();
        await userEvent.keyboard("{Shift>}{Enter}{/Shift}");
        expect(within(p).getByLabelText("Pay per worker on Sep 26")).toHaveFocus();
        await userEvent.click(within(p).getByLabelText("Cost per worker per day"));
        await userEvent.keyboard("{Enter}");
        expect(within(p).getByLabelText("Workers on Sep 21")).toHaveFocus();
    });

    it("shows a week read-only to someone who may not change it", async () => {
        renderApp(path, karim,
            http.get("/api/projects/:id/labour-weeks/:weekStart", () => HttpResponse.json({ ...site.labourWeek, canEdit: false })),
            ...siteHandlers);
        const p = await panel();
        expect(await within(p).findByText("Closed to changes.")).toBeInTheDocument();
        expect(within(p).queryByLabelText("Workers on Sep 21")).not.toBeInTheDocument();
        expect(within(p).queryByRole("button", { name: "Save changes" })).not.toBeInTheDocument();
    });

    it("reports a week that is over as one sum, saying live when the sum is missing", async () => {
        const saved: unknown[] = [];
        renderApp(path, karim,
            http.put("/api/projects/:id/labour-weeks/:weekStart", async ({ request }) => {
                saved.push(await request.json());
                return HttpResponse.json({ ...site.labourWeek, days: [], lumpSum: 900, total: 900 });
            }),
            ...siteHandlers);
        const p = await panel();
        await within(p).findByLabelText("Workers on Sep 21");
        await userEvent.click(within(p).getByRole("tab", { name: "One sum for the week" }));
        expect(within(p).queryByLabelText("Workers on Sep 21")).not.toBeInTheDocument();

        const sum = within(p).getByLabelText("Ground labour for the week");
        await userEvent.type(sum, "5");
        await userEvent.clear(sum);
        expect(within(p).getByText("Enter what the week's ground labour cost.")).toBeInTheDocument();
        expect(within(p).getByRole("button", { name: "Save changes" })).toBeDisabled();

        await userEvent.type(sum, "900");
        expect(within(p).queryByText("Enter what the week's ground labour cost.")).not.toBeInTheDocument();
        await userEvent.click(within(p).getByRole("button", { name: "Save changes" }));
        await waitFor(() => expect(saved).toHaveLength(1));
        expect(saved[0]).toEqual({ lumpSum: 900, note: null });
    });

    it("shows a week reported as one sum, and switches it back to days from the defaults", async () => {
        renderApp(path, karim,
            http.get("/api/projects/:id/labour-weeks/:weekStart", () => HttpResponse.json({ ...site.labourWeek, days: [], lumpSum: 1200, total: 1200 })),
            ...siteHandlers);
        const p = await panel();
        expect(await within(p).findByLabelText("Ground labour for the week")).toHaveValue("1,200");
        expect(within(p).getByRole("tab", { name: "One sum for the week" })).toHaveAttribute("aria-selected", "true");

        await userEvent.click(within(p).getByRole("tab", { name: "Day by day" }));
        expect(within(p).getByLabelText("Workers on Sep 21")).toBeInTheDocument();
        expect(within(p).getByLabelText("Workers on Sep 26")).toBeInTheDocument();
    });

    it("offers one sum only once the week's Saturday has come", async () => {
        renderApp(path, karim, ...siteHandlers);
        const p = await panel();
        await userEvent.click(await within(p).findByLabelText("Week"));
        await userEvent.click(screen.getByRole("option", { name: "Week of Sep 28, 2026 - no report yet" }));
        expect(await within(p).findByLabelText("Workers on Sep 30")).toBeInTheDocument();
        expect(within(p).queryByRole("tab", { name: "One sum for the week" })).not.toBeInTheDocument();
        expect(within(p).getByText("Once Saturday comes, the week can also be given as one sum.")).toBeInTheDocument();
    });
});

describe("the labour defaults", () => {
    it("are changed right in the panel, from today", async () => {
        const saved: unknown[] = [];
        renderApp(path, karim,
            http.post("/api/projects/:id/labour-defaults", async ({ request }) => { saved.push(await request.json()); return HttpResponse.json(site.labourDefaults); }),
            ...siteHandlers);
        const p = await panel();
        const workers = await within(p).findByLabelText("Ground workers per day");
        expect(within(p).queryByRole("button", { name: "Save defaults" })).not.toBeInTheDocument();
        await userEvent.clear(workers);
        await userEvent.type(workers, "8");
        expect(within(p).getByText("$200")).toBeInTheDocument();
        await userEvent.click(within(p).getByRole("button", { name: "Save defaults" }));
        await waitFor(() => expect(saved).toEqual([{ workers: 8, dailyPay: 25 }]));
        expect(await screen.findByText("Labour defaults updated")).toBeInTheDocument();
    });

    it("reach a week not reported yet, whichever comes back first", async () => {
        let saved = false;
        const eight = { ...site.labourDefaults, current: { ...site.labourDefaults.current!, workers: 8 } };
        renderApp(path, karim,
            http.post("/api/projects/:id/labour-defaults", () => { saved = true; return HttpResponse.json(eight); }),
            http.get("/api/projects/:id/labour-defaults", () => HttpResponse.json(saved ? eight : site.labourDefaults)),
            // the week comes back after the defaults do
            http.get("/api/projects/:id/labour-weeks/:weekStart", async ({ params }) => {
                if (params.weekStart !== "2026-09-28") return undefined;
                if (!saved) return HttpResponse.json(site.labourWeekOpen);
                await delay(200);
                return HttpResponse.json({ ...site.labourWeekOpen, days: site.labourWeekOpen.days.map((d) => (d.date === "2026-09-30" ? { ...d, workers: 8 } : d)) });
            }),
            ...siteHandlers);
        const p = await panel();
        await userEvent.click(await within(p).findByLabelText("Week"));
        await userEvent.click(screen.getByRole("option", { name: "Week of Sep 28, 2026 - no report yet" }));
        expect(await within(p).findByLabelText("Workers on Sep 30")).toHaveValue("6");
        const workers = within(p).getByLabelText("Ground workers per day");
        await userEvent.clear(workers);
        await userEvent.type(workers, "8");
        await userEvent.click(within(p).getByRole("button", { name: "Save defaults" }));
        await waitFor(() => expect(within(p).getByLabelText("Workers on Sep 30")).toHaveValue("8"));
    });

    it("say so when they can't be loaded", async () => {
        renderApp(path, karim,
            http.get("/api/projects/:id/labour-defaults", () => HttpResponse.json({ code: "forbidden", message: "You can't see that." }, { status: 403 })),
            ...siteHandlers);
        const p = await panel();
        expect(await within(p).findByRole("button", { name: "Try again" })).toBeInTheDocument();
    });

    it("are read-only without labour_report:manage", async () => {
        renderApp(path, withPermissions(karim, { revoke: [P.LABOUR_REPORT_MANAGE] }),
            http.get("/api/projects/:id/labour-defaults", () => HttpResponse.json({ ...site.labourDefaults, canEdit: false })),
            ...siteHandlers);
        const p = await panel();
        expect(await within(p).findByText("Each unreported week starts from these.")).toBeInTheDocument();
        expect(within(p).queryByLabelText("Ground workers per day")).not.toBeInTheDocument();
        // the week itself can still be reported
        expect(within(p).getByLabelText("Workers on Sep 21")).toBeInTheDocument();
    });

    it("say when a week not yet reported started from older ones, and keep their history", async () => {
        const changed = {
            canEdit: true,
            current: { effectiveFrom: "2026-09-29", workers: 8, dailyPay: 30, currency: "USD", setBy: { id: 10, name: "Karim Jaber" }, setAt: "2026-09-29T08:00:00Z" },
            history: [
                { effectiveFrom: "2026-09-29", workers: 8, dailyPay: 30, currency: "USD", setBy: { id: 10, name: "Karim Jaber" }, setAt: "2026-09-29T08:00:00Z" },
                { effectiveFrom: "2026-06-27", workers: 6, dailyPay: 25, currency: "USD", setBy: null, setAt: "2026-06-27T08:00:00Z" },
            ],
        };
        renderApp(path, karim,
            http.get("/api/projects/:id/labour-defaults", () => HttpResponse.json(changed)),
            ...siteHandlers);
        const p = await panel();
        await userEvent.click(await within(p).findByLabelText("Week"));
        await userEvent.click(screen.getByRole("option", { name: "Week of Sep 28, 2026 - no report yet" }));
        expect(await within(p).findByText(/as they were on these days/)).toBeInTheDocument();

        await userEvent.click(within(p).getByRole("button", { name: "History · 2" }));
        const dialog = await screen.findByRole("dialog", { name: "Labour defaults" });
        expect(within(dialog).getByText("Sep 29, 2026")).toBeInTheDocument();
        expect(within(dialog).getByText("in force · set by Karim")).toBeInTheDocument();
        expect(within(dialog).getByText("Jun 27, 2026 – Sep 28, 2026")).toBeInTheDocument();
    });
});
