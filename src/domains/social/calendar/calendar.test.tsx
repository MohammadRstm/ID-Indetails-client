import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P } from "@/app/permissions/codes";
import { addDays, fmtDayDateY } from "@/shared/format/time";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { refusedFields } from "../posts/postsTestKit";
import { calendarOf, gridOf, itemOf, liveCalendar, squareOf } from "./calendarTestKit";
import { emptyWeeks, monthDays, weekDays } from "./calendarRules";

const maya = personas.socialAdmin;
const boss = personas.superAdmin;
const viewer = withPermissions(personas.designAdmin, { grant: [P.SOCIAL_VIEW] });

// Thursday 10 December 2026, 10 AM in Beirut: the month grid runs from Monday 30 November to Sunday 3 January
const TODAY = "2026-12-10";
beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T08:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const cell = (day: string) => screen.getByRole("group", { name: new RegExp(`^${fmtDayDateY(day)}`) });

describe("the calendar's month and week", () => {
    it("places each post on the day the API gives it, with its time, where it goes, status and text, and names the holidays", async () => {
        // `at` says another day on purpose: the page never works the day out from it
        const post = itemOf(1, TODAY, { at: "2026-01-01T00:00:00Z", status: "awaiting_approval", caption: "Open day at the villa" });
        const calendar = liveCalendar(calendarOf([post, itemOf(2, "2026-12-11", { targets: [{ platform: "facebook", placement: "story", status: "pending" }] })], {
            holidays: [{ day: "2026-12-25", name: "Christmas Day" }],
        }));
        renderApp("/social/calendar", maya, ...calendar.handlers);
        expect(await screen.findByRole("heading", { name: "Calendar" })).toBeInTheDocument();
        const chip = (await within(await screen.findByRole("group", { name: /^Thursday, December 10, 2026/ })).findByRole("link", { name: /Open day at the villa/ }));
        expect(chip).toHaveAttribute("href", "/social/posts/1");
        expect(chip).toHaveTextContent("9:00 AM");
        // the status and the places are in words, not colour alone
        expect(within(chip).getByText("Awaiting approval")).toBeInTheDocument();
        expect(within(chip).getByText("Instagram post")).toBeInTheDocument();
        expect(chip.querySelector("img")).toHaveAttribute("src", "/api/content-store/thumbnails/1");
        expect(within(cell("2026-12-11")).getByText("Facebook story")).toBeInTheDocument();
        expect(within(screen.getByRole("group", { name: /^Friday, December 25, 2026, Christmas Day/ })).getByText("Christmas Day")).toBeInTheDocument();
        // the month asked for is the whole grid
        expect(calendar.box.asked[0]).toEqual({ from: "2026-11-30", to: "2027-01-03" });
        expect(screen.getByText("2 posts")).toBeInTheDocument();
    });

    it("shows an empty month as its grid of days", async () => {
        renderApp("/social/calendar", maya, ...liveCalendar().handlers);
        expect(await screen.findByText("0 posts")).toBeInTheDocument();
        expect(cell("2026-12-31")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "New post" })).toHaveAttribute("href", "/social/posts/new");
    });

    it("asks for the days on screen as it moves between months and weeks", async () => {
        const calendar = liveCalendar();
        renderApp("/social/calendar", maya, ...calendar.handlers);
        await screen.findByText("0 posts");
        await userEvent.click(screen.getByRole("button", { name: "Next month" }));
        await waitFor(() => expect(calendar.box.asked.at(-1)).toEqual({ from: "2026-12-28", to: "2027-01-31" }));
        expect(await screen.findByText("January 2027")).toBeInTheDocument();
        // (December's days were asked for already, so going back to it asks for nothing new)
        await userEvent.click(screen.getByRole("button", { name: "Today" }));
        expect(await screen.findByText("December 2026")).toBeInTheDocument();

        await userEvent.click(screen.getByRole("tab", { name: "Week" }));
        await waitFor(() => expect(calendar.box.asked.at(-1)).toEqual({ from: "2026-12-07", to: "2026-12-13" }));
        await userEvent.click(screen.getByRole("button", { name: "Previous week" }));
        await waitFor(() => expect(calendar.box.asked.at(-1)).toEqual({ from: "2026-11-30", to: "2026-12-06" }));
        await userEvent.click(screen.getByRole("button", { name: "Next week" }));
        await userEvent.click(screen.getByRole("button", { name: "Next week" }));
        await waitFor(() => expect(calendar.box.asked.at(-1)).toEqual({ from: "2026-12-14", to: "2026-12-20" }));
    });

    it("lists the days of a week with each post's status in words", async () => {
        renderApp("/social/calendar", maya, ...liveCalendar(calendarOf([itemOf(3, "2026-12-09", { status: "published", canMove: false })])).handlers);
        await userEvent.click(await screen.findByRole("tab", { name: "Week" }));
        const chip = await within(await screen.findByRole("group", { name: /^Wednesday, December 9, 2026/ })).findByRole("link", { name: /Post number 3/ });
        expect(within(chip).getByText("Published")).toBeVisible();
    });

    it("marks the weeks from today onward with nothing scheduled or awaiting approval, and no past week", async () => {
        const calendar = liveCalendar(calendarOf([itemOf(4, TODAY)]));
        renderApp("/social/calendar", maya, ...calendar.handlers);
        await screen.findByText("Post number 4");
        // this week has a scheduled post; December's later weeks have none
        const weeks = monthDays("2026-12").length / 7;
        expect(weeks).toBe(5);
        expect(screen.getAllByText("Nothing planned")).toHaveLength(3);
        // a month in the past has no marker at all
        await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
        await screen.findByText("November 2026");
        expect(screen.queryByText("Nothing planned")).toBeNull();
    });

    it("counts a draft or a published post as nothing planned (the rule, on its own)", () => {
        const days = monthDays("2026-12");
        const published = itemOf(5, "2026-12-15", { status: "published" });
        const draft = itemOf(6, "2026-12-16", { status: "draft" });
        const waiting = itemOf(7, "2026-12-22", { status: "awaiting_approval" });
        expect(emptyWeeks(days, "2026-12", TODAY, [published, draft, waiting])).toEqual(new Set(["2026-12-07", "2026-12-14", "2026-12-28"]));
        // weeks before today never count; the week that holds today still can
        expect(emptyWeeks(days, "2026-12", TODAY, []).has("2026-11-30")).toBe(false);
        expect(emptyWeeks(days, "2026-12", TODAY, []).has("2026-12-07")).toBe(true);
        expect(emptyWeeks(days, "2026-12", "2026-12-14", []).has("2026-12-07")).toBe(false);
        expect(weekDays("2026-12-10")).toEqual(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
        expect(addDays("2026-12-10", 1)).toBe("2026-12-11");
    });

    it("lists the rest of a busy day in a window", async () => {
        const many = [1, 2, 3, 4, 5].map((i) => itemOf(10 + i, TODAY, { time: `0${i}:00`, caption: `Busy ${i}` }));
        renderApp("/social/calendar", maya, ...liveCalendar(calendarOf(many)).handlers);
        await userEvent.click(await screen.findByRole("button", { name: "+2 more" }));
        const dialog = await screen.findByRole("dialog");
        expect(within(dialog).getAllByRole("link")).toHaveLength(5);
    });

    it("offers a new post on a day from today onward to whoever manages posts, and nothing to a viewer", async () => {
        renderApp("/social/calendar", maya, ...liveCalendar().handlers);
        expect(await screen.findByRole("link", { name: "New post on Friday, December 11, 2026" })).toHaveAttribute("href", "/social/posts/new?day=2026-12-11");
        expect(screen.queryByRole("link", { name: "New post on Wednesday, December 9, 2026" })).toBeNull();
    });

    it("gives a viewer the calendar with no way to write or move", async () => {
        renderApp("/social/calendar", viewer, ...liveCalendar(calendarOf([itemOf(8, TODAY, { canMove: false })], { canManage: false })).handlers);
        await screen.findByText("Post number 8");
        expect(screen.queryByRole("link", { name: "New post" })).toBeNull();
        expect(screen.queryByRole("link", { name: /^New post on/ })).toBeNull();
        expect(screen.queryByRole("button", { name: /^Move post/ })).toBeNull();
    });

    it("asks for fresh thumbnail links once when a picture fails to load", async () => {
        const calendar = liveCalendar(calendarOf([itemOf(9, TODAY)]));
        renderApp("/social/calendar", maya, ...calendar.handlers);
        const image = (await screen.findByText("Post number 9")).closest("a")!.querySelector("img") as HTMLImageElement;
        expect(calendar.box.asked).toHaveLength(1);
        fireEvent.error(image);
        await waitFor(() => expect(calendar.box.asked).toHaveLength(2));
    });
});

describe("moving a post", () => {
    const sent: { path: string; body: { scheduledAt: string } }[] = [];
    const answers = (refuse = false) => [
        http.post("/api/social/posts/:id/:step", async ({ request, params }) => {
            sent.push({ path: `${params.id}/${params.step}`, body: (await request.json()) as { scheduledAt: string } });
            return refuse ? HttpResponse.json(refusedFields({ scheduledAt: ["Choose a time that hasn't passed."] }).body, { status: 400 }) : HttpResponse.json({ id: 1, scheduledAt: sent.at(-1)!.body.scheduledAt });
        }),
    ];
    beforeEach(() => { sent.length = 0; });

    it("sets the time for whoever publishes: the window starts from the post's time, and the day is changed", async () => {
        const post = itemOf(1, "2026-12-14", { caption: "Open day" });
        renderApp("/social/calendar", boss, ...liveCalendar(calendarOf([post], { canPublish: true })).handlers, ...answers());
        await userEvent.click(await screen.findByRole("button", { name: "Move post: Open day" }));
        const dialog = await screen.findByRole("dialog", { name: "Move post" });
        const date = within(dialog).getByLabelText("Date");
        expect(date).toHaveValue("Dec 14, 2026");
        await userEvent.clear(date);
        await userEvent.type(date, "2026-12-18");
        await userEvent.tab();
        await userEvent.click(within(dialog).getByRole("button", { name: "Move" }));
        // 9:00 in Beirut is 7:00 UTC: the time of day is kept, as a company time
        await waitFor(() => expect(sent).toEqual([{ path: "1/schedule", body: { scheduledAt: "2026-12-18T07:00:00.000Z" } }]));
        expect(await screen.findByText("Post moved")).toBeInTheDocument();
    });

    it("asks for the time for whoever drafts, and says it waits for approval", async () => {
        renderApp("/social/calendar", maya, ...liveCalendar(calendarOf([itemOf(1, "2026-12-14", { caption: "Open day" })], { canPublish: false })).handlers, ...answers());
        await userEvent.click(await screen.findByRole("button", { name: "Move post: Open day" }));
        await userEvent.click(within(await screen.findByRole("dialog", { name: "Move post" })).getByRole("button", { name: "Move" }));
        await waitFor(() => expect(sent).toEqual([{ path: "1/submit", body: { scheduledAt: "2026-12-14T07:00:00.000Z" } }]));
        expect(await screen.findByText("New time asked for")).toBeInTheDocument();
        expect(screen.getByText("The post waits for approval at the new time.")).toBeInTheDocument();
    });

    it("shows the API's refusal under the field and keeps the window", async () => {
        renderApp("/social/calendar", boss, ...liveCalendar(calendarOf([itemOf(1, "2026-12-14", { caption: "Open day" })], { canPublish: true })).handlers, ...answers(true));
        await userEvent.click(await screen.findByRole("button", { name: "Move post: Open day" }));
        const dialog = await screen.findByRole("dialog", { name: "Move post" });
        await userEvent.click(within(dialog).getByRole("button", { name: "Move" }));
        expect(await within(dialog).findByText("Choose a time that hasn't passed.")).toBeInTheDocument();
    });

    it("moves a post that is dragged onto another day, keeping its time of day", async () => {
        renderApp("/social/calendar", boss, ...liveCalendar(calendarOf([itemOf(1, "2026-12-14", { caption: "Open day" })], { canPublish: true })).handlers, ...answers());
        const chip = (await screen.findByText("Open day")).closest("a") as HTMLElement;
        expect(chip).toHaveAttribute("draggable", "true");
        fireEvent.dragStart(chip);
        fireEvent.dragOver(cell("2026-12-17"));
        fireEvent.drop(cell("2026-12-17"));
        await waitFor(() => expect(sent).toEqual([{ path: "1/schedule", body: { scheduledAt: "2026-12-17T07:00:00.000Z" } }]));
    });

    it("leaves a dragged post where it was when the API refuses the day, and says why", async () => {
        renderApp("/social/calendar", boss, ...liveCalendar(calendarOf([itemOf(1, "2026-12-14", { caption: "Open day" })], { canPublish: true })).handlers, ...answers(true));
        const chip = (await screen.findByText("Open day")).closest("a") as HTMLElement;
        fireEvent.dragStart(chip);
        fireEvent.drop(cell("2026-12-11"));
        expect(await screen.findByText("Choose a time that hasn't passed.")).toBeInTheDocument();
        expect(within(cell("2026-12-14")).getByText("Open day")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
        expect(screen.queryByText("Choose a time that hasn't passed.")).toBeNull();
    });

    it("never offers to move a post that can't be moved", async () => {
        renderApp("/social/calendar", boss, ...liveCalendar(calendarOf([itemOf(1, TODAY, { status: "published", canMove: false, caption: "Out already" })], { canPublish: true })).handlers);
        const chip = (await screen.findByText("Out already")).closest("a") as HTMLElement;
        expect(chip).toHaveAttribute("draggable", "false");
        expect(screen.queryByRole("button", { name: /^Move post/ })).toBeNull();
    });
});

describe("the Instagram grid", () => {
    it("shows the posts to come first, in the order given and marked, then the ones already out, three across", async () => {
        const grid = gridOf({
            upcoming: [squareOf(1, { status: "scheduled", at: "2026-12-20T07:00:00Z", caption: "Later" }), squareOf(2, { status: "awaiting_approval", at: "2026-12-12T07:00:00Z", caption: "Sooner" })],
            published: [squareOf(3, { caption: "Out one" }), squareOf(4, { caption: "Out two" })],
        });
        renderApp("/social/calendar", maya, ...liveCalendar(calendarOf([]), grid).handlers);
        await userEvent.click(await screen.findByRole("tab", { name: "Grid" }));
        expect(await screen.findByRole("heading", { name: "idindetails" })).toBeInTheDocument();
        const squares = within(await screen.findByRole("list", { name: "Instagram grid" })).getAllByRole("link");
        expect(squares.map((a) => a.getAttribute("href"))).toEqual(["/social/posts/1", "/social/posts/2", "/social/posts/3", "/social/posts/4"]);
        expect(squares[0]).toHaveAccessibleName(/^Scheduled for Dec 20, 9:00 AM: Later/);
        expect(squares[0]).toHaveTextContent("Scheduled · Dec 20, 9:00 AM");
        expect(squares[1]).toHaveTextContent("Awaiting approval · Dec 12, 9:00 AM");
        expect(squares[2]).not.toHaveTextContent("Scheduled");
        expect(squares[2].querySelector("img")).toHaveAttribute("src", "/api/content-store/thumbnails/3");
    });

    it("says so when no Instagram account is connected, and when there is nothing to show", async () => {
        renderApp("/social/calendar", maya, ...liveCalendar(calendarOf([]), gridOf({ accountName: null })).handlers);
        await userEvent.click(await screen.findByRole("tab", { name: "Grid" }));
        expect(await screen.findByText("No Instagram account is connected.")).toBeInTheDocument();
        expect(screen.getByText("Nothing on the grid yet")).toBeInTheDocument();
    });
});

describe("the calendar's platform chips", () => {
    it("hides the posts with no place on the platform chosen, and shows them again on All", async () => {
        const calendar = liveCalendar(calendarOf([
            itemOf(1, TODAY, { caption: "On Instagram" }),
            itemOf(2, TODAY, { caption: "On Facebook", targets: [{ platform: "facebook", placement: "feed", status: "pending" }] }),
            itemOf(3, "2026-12-11", { caption: "On both", targets: [{ platform: "facebook", placement: "feed", status: "pending" }, { platform: "instagram", placement: "story", status: "pending" }] }),
        ]));
        renderApp("/social/calendar", maya, ...calendar.handlers);
        await screen.findByText("3 posts");
        const chips = screen.getByRole("group", { name: "Platform" });
        await userEvent.click(within(chips).getByRole("button", { name: "Facebook" }));
        expect(screen.getByText("2 posts")).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /On Instagram/ })).toBeNull();
        expect(screen.getByRole("link", { name: /On Facebook/ })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: /On both/ })).toBeInTheDocument();
        await userEvent.click(within(chips).getByRole("button", { name: "Instagram" }));
        expect(screen.queryByRole("link", { name: /On Facebook/ })).toBeNull();
        await userEvent.click(within(chips).getByRole("button", { name: "All" }));
        expect(screen.getByText("3 posts")).toBeInTheDocument();
    });

    it("puts the platform's logo on a chip in place of the letters, and keeps the words for screen readers", async () => {
        renderApp("/social/calendar", maya, ...liveCalendar(calendarOf([itemOf(1, TODAY)])).handlers);
        const chip = await screen.findByRole("link", { name: /Post number 1/ });
        expect(chip.querySelector('svg[data-platform="instagram"]')).not.toBeNull();
        expect(chip).not.toHaveTextContent("IG");
        expect(chip.querySelector(".sr-only")).toHaveTextContent("Instagram post");
    });

    it("has no platform chips on the grid, which is Instagram's", async () => {
        renderApp("/social/calendar", maya, ...liveCalendar(calendarOf([]), gridOf({ accountName: null })).handlers);
        await screen.findByText("0 posts");
        await userEvent.click(screen.getByRole("tab", { name: "Grid" }));
        await screen.findByText("No Instagram account is connected.");
        expect(screen.queryByRole("group", { name: "Platform" })).toBeNull();
    });
});
