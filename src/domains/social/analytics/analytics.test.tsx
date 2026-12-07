import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P } from "@/app/permissions/codes";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { livePost, postOf, servedOptions, targetOf } from "../posts/postsTestKit";
import { liveAnalytics, reportOf } from "./analyticsTestKit";
import { fmtChange, fmtFigure, presetRange } from "./figures";

const maya = personas.socialAdmin;
const boss = personas.superAdmin;
// someone who may see the area, and not how the posts do
const viewer = withPermissions(personas.designAdmin, { grant: [P.SOCIAL_VIEW] });

// Thursday 10 December 2026, 10 AM in Beirut
beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T08:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("the figures' formatting", () => {
    it("shows a figure the platform didn't give as a dash, never as 0", () => {
        expect(fmtFigure(null)).toBe("–");
        expect(fmtFigure(0)).toBe("0");
        expect(fmtFigure(12345)).toBe("12,345");
    });

    it("signs a change in followers", () => {
        expect(fmtChange(12)).toBe("+12");
        expect(fmtChange(-3)).toBe("−3");
        expect(fmtChange(0)).toBe("0");
        expect(fmtChange(null)).toBe("");
    });
});

describe("the Analytics page", () => {
    it("shows each account, the platforms' totals, the top posts and every post as the API gives them", async () => {
        const live = liveAnalytics();
        renderApp("/social/analytics", maya, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Analytics" })).toBeInTheDocument();
        expect(screen.getByText(/Facebook's and Instagram's own, read once a day/)).toBeInTheDocument();

        // the last 30 days, ending today
        const asked = presetRange(30);
        await waitFor(() => expect(live.box.asked[0]).toEqual(asked));
        expect(asked).toEqual({ from: "2026-11-11", to: "2026-12-10" });
        expect(await screen.findByText(/Figures read 3 minutes ago/)).toBeInTheDocument();

        const instagram = await screen.findByRole("group", { name: "Instagram idindetails" });
        expect(within(instagram).getByText("5,400")).toBeInTheDocument();
        expect(within(instagram).getByText("+12")).toBeInTheDocument();
        expect(within(instagram).getByText("20,000")).toBeInTheDocument();
        expect(within(instagram).getByText("41,000")).toBeInTheDocument();
        expect(within(instagram).getByRole("img", { name: "Followers of idindetails by day" })).toBeInTheDocument();
        // a fall is signed, a figure the platform didn't give is a dash, and one reading draws no chart
        const facebook = screen.getByRole("group", { name: "Facebook ID InDetails" });
        expect(within(facebook).getByText("−3")).toBeInTheDocument();
        expect(within(facebook).getAllByText("–")).toHaveLength(2);
        expect(within(facebook).queryByRole("img")).toBeNull();

        const totals = screen.getByText("By platform").closest(".panel") as HTMLElement;
        const instagramTotals = within(totals).getByRole("row", { name: /Instagram/ });
        expect(within(instagramTotals).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Instagram", "5", "4,200", "9,000", "310"]);

        const top = screen.getByRole("list", { name: "Top posts" });
        const best = within(top).getByRole("link");
        expect(best).toHaveAttribute("href", "/social/posts/1");
        expect(best).toHaveTextContent("Post number 1");
        expect(best).toHaveTextContent("Instagram post");
        expect(best).toHaveTextContent("100 interactions");
        expect(best).toHaveTextContent("1,200 reach · 3,400 views");
        expect(best.querySelector("img")).toHaveAttribute("src", "/api/content-store/thumbnails/1");
    });

    it("lists every post with its figures, a dash for one the platform didn't give, and Not read yet for a place with no reading", async () => {
        renderApp("/social/analytics", maya, ...liveAnalytics().handlers);
        const all = (await screen.findByText("All posts")).closest(".panel") as HTMLElement;
        const rows = within(all).getAllByRole("row").slice(1);
        expect(rows).toHaveLength(3);

        const [first, second, third] = rows;
        expect(within(first).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Dec 1", "Instagram post", "Post number 1", "1,200", "3,400", "80", "6", "4", "10", "100", ""]);
        expect(within(first).getByRole("link", { name: "Post number 1" })).toHaveAttribute("href", "/social/posts/1");
        const outside = within(first).getByRole("link", { name: /Open the Instagram post on Instagram/ });
        expect(outside).toHaveAttribute("href", "https://www.instagram.com/p/post1/");
        expect(outside).toHaveAttribute("target", "_blank");
        expect(outside).toHaveAttribute("rel", "noopener noreferrer");

        expect(within(second).getByText("Not read yet")).toBeInTheDocument();
        expect(within(second).queryByText("0")).toBeNull();

        // Facebook gave no views and no saves: dashes, and with no link to the platform there is no icon
        expect(within(third).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Dec 1", "Facebook story", "Post number 3", "1,200", "–", "80", "6", "4", "–", "100", ""]);
        expect(within(third).queryByRole("link", { name: /Open the/ })).toBeNull();
        // the table scrolls sideways on a phone, as the app's other wide tables do
        expect(all.querySelector(".tbl-wrap > table.tbl-min")).not.toBeNull();
    });

    it("asks the API for the span that was chosen", async () => {
        const live = liveAnalytics();
        renderApp("/social/analytics", maya, ...live.handlers);
        await waitFor(() => expect(live.box.asked).toHaveLength(1));

        await userEvent.click(screen.getByRole("tab", { name: "7 days" }));
        await waitFor(() => expect(live.box.asked.at(-1)).toEqual({ from: "2026-12-04", to: "2026-12-10" }));
        await userEvent.click(screen.getByRole("tab", { name: "90 days" }));
        await waitFor(() => expect(live.box.asked.at(-1)).toEqual({ from: "2026-09-12", to: "2026-12-10" }));

        // a custom span starts from the one being looked at, and a day typed moves its start
        await userEvent.click(screen.getByRole("tab", { name: "Custom" }));
        const from = screen.getByLabelText("From");
        await userEvent.clear(from);
        await userEvent.type(from, "Nov 1, 2026");
        await userEvent.tab();
        await waitFor(() => expect(live.box.asked.at(-1)).toEqual({ from: "2026-11-01", to: "2026-12-10" }));
    });

    it("says the connection isn't set up, with a link to Accounts and no figures", async () => {
        renderApp("/social/analytics", maya, ...liveAnalytics(reportOf({ configured: false, lastReadAt: null, accounts: [], totals: [], posts: [], top: [] })).handlers);
        expect(await screen.findByText("Facebook and Instagram aren't connected yet")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Open Accounts" })).toHaveAttribute("href", "/social/accounts");
        expect(screen.queryByRole("button", { name: "Refresh" })).toBeNull();
        expect(screen.queryByRole("heading", { name: "Accounts" })).toBeNull();
    });

    it("says no figures have been read yet, with Refresh to read them", async () => {
        const live = liveAnalytics(reportOf({ lastReadAt: null, accounts: [], totals: [], posts: [], top: [] }));
        renderApp("/social/analytics", maya, ...live.handlers);
        expect(await screen.findByText("No figures have been read yet")).toBeInTheDocument();
        expect(screen.getAllByRole("button", { name: "Refresh" })).toHaveLength(1);
        expect(screen.queryByText("By platform")).toBeNull();

        live.box.report = reportOf();
        await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
        expect(await screen.findByText("By platform")).toBeInTheDocument();
        expect(live.box.refreshed).toBe(1);
    });

    it("reads the figures now, says how many were read and asks for the page's figures again", async () => {
        const live = liveAnalytics();
        renderApp("/social/analytics", maya, ...live.handlers);
        await screen.findByRole("group", { name: "Instagram idindetails" });
        const before = live.box.asked.length;
        await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
        expect(await screen.findByText("Read the figures of 4 accounts and posts")).toBeInTheDocument();
        expect(live.box.refreshed).toBe(1);
        await waitFor(() => expect(live.box.asked.length).toBeGreaterThan(before));
    });

    it("shows the API's own words when the figures were read a moment ago", async () => {
        const live = liveAnalytics();
        live.box.refuse = { status: 422, body: { type: "unprocessable", code: "social_figures_just_read", message: "The figures were read a few minutes ago. Try again later." } };
        renderApp("/social/analytics", maya, ...live.handlers);
        await screen.findByRole("group", { name: "Instagram idindetails" });
        await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
        expect(await screen.findByText("The figures were read a few minutes ago. Try again later.")).toBeInTheDocument();
        expect(screen.queryByText(/Read the figures of/)).toBeNull();
    });

    it("asks for fresh thumbnail links once when a picture fails to load", async () => {
        const live = liveAnalytics();
        renderApp("/social/analytics", maya, ...live.handlers);
        const image = (await screen.findByRole("list", { name: "Top posts" })).querySelector("img") as HTMLImageElement;
        expect(live.box.asked).toHaveLength(1);
        fireEvent.error(image);
        await waitFor(() => expect(live.box.asked).toHaveLength(2));
    });

    it("is open to a super admin", async () => {
        renderApp("/social/analytics", boss, ...liveAnalytics().handlers);
        expect(await screen.findByRole("group", { name: "Instagram idindetails" })).toBeInTheDocument();
    });

    it("is refused to someone who may see social media but not how it does, and asks for nothing", async () => {
        const live = liveAnalytics();
        renderApp("/social/analytics", viewer, ...live.handlers);
        expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
        expect(live.box.asked).toHaveLength(0);
    });
});

describe("a post's own figures", () => {
    const out = (change = {}) => postOf(7, {
        status: "published", canEdit: false, canPublish: false, canDelete: false, canSubmit: false, canSchedule: false,
        targets: [targetOf(70, "instagram", "feed", { status: "published" }), targetOf(71, "facebook", "feed", { status: "published" })], ...change,
    });

    it("shows each place's latest figures, a dash for one the platform didn't give, Not read yet, and a chart of interactions by day", async () => {
        const analytics = liveAnalytics();
        renderApp("/social/posts/7", maya, servedOptions(), ...analytics.handlers, ...livePost(out()).handlers);
        const section = (await screen.findByText("Figures")).closest(".panel") as HTMLElement;
        const instagram = await within(section).findByRole("group", { name: "Figures of the Instagram post" });
        expect(instagram).toHaveTextContent("Reach1,200");
        expect(instagram).toHaveTextContent("Interactions100");
        expect(instagram).toHaveTextContent("Saves–");
        expect(within(instagram).getByRole("img", { name: "Interactions of the Instagram post by day" })).toBeInTheDocument();
        expect(within(within(section).getByRole("group", { name: "Figures of the Facebook post" })).getByText("Not read yet")).toBeInTheDocument();
        expect(section).toHaveTextContent("Read 1 hour ago");
        expect(analytics.box.postAsked).toBe(1);
    });

    it("is asked for a post that is partly out too", async () => {
        const analytics = liveAnalytics();
        renderApp("/social/posts/7", boss, servedOptions(), ...analytics.handlers, ...livePost(out({ status: "partly_published" })).handlers);
        expect(await screen.findByText("Figures")).toBeInTheDocument();
    });

    it("has no figures for a post that hasn't gone out, and asks for none", async () => {
        const analytics = liveAnalytics();
        renderApp("/social/posts/7", maya, servedOptions(), ...analytics.handlers, ...livePost(out({ status: "scheduled", scheduledAt: "2099-01-01T08:00:00Z" })).handlers);
        await screen.findByText("Where it went");
        expect(screen.queryByText("Figures")).toBeNull();
        expect(analytics.box.postAsked).toBe(0);
    });

    it("shows nothing, and asks for nothing, to someone without the permission", async () => {
        const analytics = liveAnalytics();
        const noFigures = withPermissions(maya, { revoke: [P.SOCIAL_ANALYTICS_VIEW] });
        renderApp("/social/posts/7", noFigures, servedOptions(), ...analytics.handlers, ...livePost(out()).handlers);
        await screen.findByText("Where it went");
        expect(screen.queryByText("Figures")).toBeNull();
        expect(analytics.box.postAsked).toBe(0);
    });
});

describe("finding a post in All posts", () => {
    it("filters the table by the words in the text and by platform, and says when none match", async () => {
        renderApp("/social/analytics", maya, ...liveAnalytics().handlers);
        const all = (await screen.findByText("All posts")).closest(".panel") as HTMLElement;
        const rowsOf = () => within(all).getAllByRole("row").slice(1);
        expect(rowsOf()).toHaveLength(3);

        await userEvent.click(within(all).getByRole("button", { name: "Facebook" }));
        expect(rowsOf()).toHaveLength(1);
        expect(rowsOf()[0]).toHaveTextContent("Post number 3");
        await userEvent.click(within(all).getByRole("button", { name: "All" }));
        await userEvent.type(within(all).getByRole("textbox", { name: "Search the text of the posts" }), "number 1");
        expect(rowsOf()).toHaveLength(1);
        expect(rowsOf()[0]).toHaveTextContent("Post number 1");
        await userEvent.click(within(all).getByRole("button", { name: "Facebook" }));
        expect(within(all).getByText("No post matches.")).toBeInTheDocument();
    });

    it("shows the platforms' logos beside their names in the account cards, the totals and the table", async () => {
        renderApp("/social/analytics", maya, ...liveAnalytics().handlers);
        const card = await screen.findByRole("group", { name: "Instagram idindetails" });
        expect(card.querySelector('svg[data-platform="instagram"]')).not.toBeNull();
        const totals = screen.getByText("By platform").closest(".panel") as HTMLElement;
        expect(totals.querySelector('svg[data-platform="instagram"]')).not.toBeNull();
        const all = screen.getByText("All posts").closest(".panel") as HTMLElement;
        expect(all.querySelector('td svg[data-platform="facebook"]')).not.toBeNull();
        expect(screen.getByRole("list", { name: "Top posts" }).querySelector('svg[data-platform="instagram"]')).not.toBeNull();
    });
});
