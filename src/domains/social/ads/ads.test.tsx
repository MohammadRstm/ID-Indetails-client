import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P } from "@/app/permissions/codes";
import { permissionsOf } from "@/app/permissions/permissions";
import { socialNav } from "@/app/routing/routeTable";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { leadRowOf, liveLeads } from "../leads/leadsTestKit";
import { adDetailOf, adOf, adsOf, liveAds } from "./adsTestKit";
import { fmtAdMoney, resultOf, spendsUpTo } from "./adsApi";

const boss = personas.superAdmin;
const maya = personas.socialAdmin;

// Thursday 10 December 2026, 10 AM in Beirut
beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T08:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const kpi = (label: string) => screen.getByText(label, { selector: ".kpi-label" }).closest(".kpi") as HTMLElement;

describe("the ads' figures", () => {
    it("writes money to the cent in the ad account's currency, and a dash when there is none", () => {
        expect(fmtAdMoney(1234.5, "USD")).toBe("$1,234.50");
        expect(fmtAdMoney(9, "EUR")).toBe("9.00 EUR");
        expect(fmtAdMoney(null, "USD")).toBe("–");
    });

    it("counts each goal's own result, and what a boost spends at most", () => {
        expect(resultOf(adOf(1, { goal: "seen", reach: 10 }))).toBe(10);
        expect(resultOf(adOf(1, { goal: "messages", messages: 3 }))).toBe(3);
        expect(resultOf(adOf(1, { goal: "leads", leads: 2 }))).toBe(2);
        expect(resultOf(adOf(1, { goal: "other", clicks: 7 }))).toBe(7);
        expect(spendsUpTo(10, true, 7)).toBe(70);
        expect(spendsUpTo(50, false, 7)).toBe(50);
    });
});

describe("the Ads page", () => {
    it("shows the period's totals, every campaign and the caps as the API gives them", async () => {
        const live = liveAds();
        renderApp("/social/ads", boss, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Ads" })).toBeInTheDocument();
        await waitFor(() => expect(live.box.asked[0]).toEqual({ from: "2026-11-11", to: "2026-12-10" }));

        expect(await screen.findByText(/Figures read 10 minutes ago/)).toBeInTheDocument();
        expect(kpi("Spend")).toHaveTextContent("$1,234.50");
        expect(kpi("Messages")).toHaveTextContent("37");
        expect(kpi("Leads")).toHaveTextContent("12");
        expect(kpi("Daily reach, added up")).toHaveTextContent("45,000");
        expect(kpi("Cost per message")).toHaveTextContent("$4.25");
        expect(kpi("Cost per lead")).toHaveTextContent("$18.50");

        const table = screen.getByText("Campaigns", { selector: ".panel-title" }).closest(".panel") as HTMLElement;
        const [boost, chats] = within(table).getAllByRole("row").slice(1);
        expect(within(boost).getByRole("link", { name: "Boost 1" })).toHaveAttribute("href", "/social/ads/1");
        expect(boost).toHaveTextContent("Instagram post");
        expect(boost.querySelector('svg[data-platform="instagram"]')).not.toBeNull();
        expect(boost).toHaveTextContent("Active");
        expect(boost).toHaveTextContent("$42.50");
        // a Seen campaign's result is its reach: shown once, in the reach column, which says it adds up each day's
        const cells = within(boost).getAllByRole("cell");
        expect(cells[5]).toHaveTextContent(/^–$/);
        expect(cells[6]).toHaveTextContent("3,200");
        expect(within(table).getByRole("columnheader", { name: "Daily reach, added up" })).toBeInTheDocument();
        expect(within(boost).queryByText("Made in Ads Manager")).toBeNull();
        // a campaign made in Ads Manager says so, and shows on both platforms
        expect(within(chats).getByText("Made in Ads Manager")).toBeInTheDocument();
        expect(chats).toHaveTextContent("Paused");
        expect(chats).toHaveTextContent("37 messages");
        expect(chats.querySelector('svg[data-platform="facebook"]')).not.toBeNull();

        const caps = within(screen.getByText("Spending caps").closest(".panel") as HTMLElement);
        expect(caps.getByText("Per boost").nextSibling).toHaveTextContent("$200.00");
        expect(caps.getByText("Per month").nextSibling).toHaveTextContent("$1,000.00");
        expect(caps.getByText("Planned this month").nextSibling).toHaveTextContent("$350.00");
        expect(caps.getByText("Spent this month").nextSibling).toHaveTextContent("$120.75");
        expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
    });

    it("asks the API for the goal, the status and the words chosen", async () => {
        const live = liveAds();
        renderApp("/social/ads", boss, ...live.handlers);
        const table = (await screen.findByText("Campaigns", { selector: ".panel-title" })).closest(".panel") as HTMLElement;

        await userEvent.click(within(table).getByRole("button", { name: "Messages" }));
        await waitFor(() => expect(live.box.asked.at(-1)).toMatchObject({ goal: "messages" }));

        await userEvent.click(within(table).getByRole("button", { name: "Status" }));
        await userEvent.click(await screen.findByRole("option", { name: "Paused" }));
        await waitFor(() => expect(live.box.asked.at(-1)).toMatchObject({ goal: "messages", status: "paused" }));

        await userEvent.type(within(table).getByRole("textbox", { name: "Search the campaigns' names" }), "winter");
        await waitFor(() => expect(live.box.asked.at(-1)).toMatchObject({ search: "winter" }));
    });

    it("shows the campaigns 20 to a page, and starts again on the first page when the goal changes", async () => {
        const campaigns = Array.from({ length: 45 }, (_, i) => adOf(i + 1));
        renderApp("/social/ads", boss, ...liveAds(adsOf({ campaigns })).handlers);
        const table = (await screen.findByText("Campaigns", { selector: ".panel-title" })).closest(".panel") as HTMLElement;
        const names = () => within(table).getAllByRole("link").map((l) => l.textContent);

        await within(table).findByText("1–20 of 45");
        expect(names()).toHaveLength(20);
        expect(names()[0]).toBe("Boost 1");

        await userEvent.click(within(table).getByRole("button", { name: "Next page" }));
        expect(within(table).getByText("21–40 of 45")).toBeInTheDocument();
        expect(names()[0]).toBe("Boost 21");

        await userEvent.click(within(table).getByRole("button", { name: "Messages" }));
        expect(await within(table).findByText("1–20 of 45")).toBeInTheDocument();
    });

    it("says ads aren't connected yet, and still shows the figures already read, without Refresh", async () => {
        renderApp("/social/ads", boss, ...liveAds(adsOf({ connected: false })).handlers);
        expect(await screen.findByText(/Ads aren't connected yet: the company's Meta ad account isn't set. Figures already read still show./)).toBeInTheDocument();
        expect(kpi("Spend")).toHaveTextContent("$1,234.50");
        expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
    });

    it("changes the caps, sending an emptied box as no cap", async () => {
        const live = liveAds();
        renderApp("/social/ads", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Change caps" }));
        const dialog = await screen.findByRole("dialog");
        const perBoost = within(dialog).getByLabelText("Per boost");
        await userEvent.clear(perBoost);
        await userEvent.type(perBoost, "150");
        await userEvent.clear(within(dialog).getByLabelText("Per month"));
        await userEvent.click(within(dialog).getByRole("button", { name: "Save caps" }));
        await waitFor(() => expect(live.box.capsSent).toEqual([{ perBoost: 150, perMonth: null }]));
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        const caps = within(screen.getByText("Spending caps").closest(".panel") as HTMLElement);
        await waitFor(() => expect(caps.getByText("Per month").nextSibling).toHaveTextContent("No cap"));
    });

    it("is neither listed nor opened for social media's own staff, who don't hold it by default", async () => {
        expect(socialNav(permissionsOf(maya)).map((i) => i.label)).not.toContain("Ads");
        expect(socialNav(permissionsOf(maya)).map((i) => i.label)).not.toContain("Leads");
        const live = liveAds();
        renderApp("/social/ads", maya, ...live.handlers);
        expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
        expect(live.box.asked).toHaveLength(0);
    });

    it("opens for one of the area's staff given it by hand", async () => {
        const given = withPermissions(maya, { grant: [P.SOCIAL_ADS_MANAGE] });
        expect(socialNav(permissionsOf(given)).map((i) => i.label)).toContain("Ads");
        renderApp("/social/ads", given, ...liveAds().handlers);
        expect(await screen.findByRole("heading", { name: "Ads" })).toBeInTheDocument();
    });
});

describe("a campaign's page", () => {
    it("shows its days, its audience and its post, and pauses it", async () => {
        const live = liveAds();
        live.box.acted = adDetailOf(adOf(1, { status: "paused", canPause: false, canResume: true }));
        renderApp("/social/ads/1", boss, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Boost 1" })).toBeInTheDocument();
        expect(screen.getByRole("img", { name: "Spend by day" })).toBeInTheDocument();
        expect(screen.getByRole("img", { name: "Reach by day" })).toBeInTheDocument();
        expect(screen.getByText("Lebanon, Beirut (+20 km)")).toBeInTheDocument();
        expect(screen.getByText("25 to 65+")).toBeInTheDocument();
        expect(screen.getByText("Architecture")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Open the post" })).toHaveAttribute("href", "/social/posts/7");

        await userEvent.click(screen.getByRole("button", { name: "Pause" }));
        await waitFor(() => expect(live.box.actions).toEqual(["pause"]));
        expect(await screen.findByRole("button", { name: "Start again" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
    });

    it("shows the leads a Leads ad brought, as the Leads page's cards, to whoever may see leads", async () => {
        const live = liveAds();
        live.box.detail = adDetailOf(adOf(1, { goal: "leads", leads: 2 }), { leadFormName: "Villa enquiry" });
        const leads = liveLeads([leadRowOf(1, { fullName: "Rana Saad", campaignId: 1 }), leadRowOf(2, { fullName: "Karim Aoun", status: "contacted", campaignId: 1 })]);
        renderApp("/social/ads/1", boss, ...live.handlers, ...leads.handlers);
        const grid = await screen.findByRole("list", { name: "Its leads" });
        expect(within(grid).getAllByRole("listitem")).toHaveLength(2);
        expect(within(grid).getByText("Rana Saad")).toBeInTheDocument();
        // only this ad's leads are asked for, and the ad they came from goes without saying
        expect(leads.box.asked[0]).toMatchObject({ campaignId: "1" });
        expect(within(grid).queryByText(/Villa leads/)).toBeNull();
        await userEvent.click(within(grid).getByRole("button", { name: "Open Rana Saad" }));
        expect(await screen.findByRole("dialog")).toBeInTheDocument();
    });

    it("leaves the leads out for someone who may not see them", async () => {
        const live = liveAds();
        live.box.detail = adDetailOf(adOf(1, { goal: "leads", leads: 2 }));
        const leads = liveLeads();
        renderApp("/social/ads/1", withPermissions(boss, { revoke: [P.SOCIAL_LEADS_VIEW] }), ...live.handlers, ...leads.handlers);
        expect(await screen.findByRole("heading", { name: "Boost 1" })).toBeInTheDocument();
        expect(screen.queryByRole("list", { name: "Its leads" })).toBeNull();
        expect(leads.box.asked).toEqual([]);
    });

    it("asks before stopping, since it can't be undone", async () => {
        const live = liveAds();
        renderApp("/social/ads/1", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Stop" }));
        const dialog = await screen.findByRole("dialog");
        expect(dialog).toHaveTextContent("This can't be undone");
        await userEvent.click(within(dialog).getByRole("button", { name: "Keep it" }));
        expect(live.box.actions).toEqual([]);

        await userEvent.click(screen.getByRole("button", { name: "Stop" }));
        await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Stop the ad" }));
        await waitFor(() => expect(live.box.actions).toEqual(["stop"]));
    });

    it("shows Meta's reason for a failed boost, and tries it again", async () => {
        const live = liveAds();
        live.box.detail = adDetailOf(adOf(1, { status: "failed", canPause: false, canStop: false, canRetry: true, errorMessage: "The ad account has no card." }));
        renderApp("/social/ads/1", boss, ...live.handlers);
        expect(await screen.findByText("The ad account has no card.")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Try again" }));
        await waitFor(() => expect(live.box.actions).toEqual(["retry"]));
    });
});
