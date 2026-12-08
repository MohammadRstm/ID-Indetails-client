import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { live } from "@/test/liveHub";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { POSTS_MS } from "./postsApi";
import { livePost, livePosts, optionsOf, postOf, postsOf, postsPath, refusedFields, servedOptions, summaryOf, targetOf } from "./postsTestKit";

const maya = personas.socialAdmin;
const boss = personas.superAdmin;
const ask = renderApp;

const waits = { ...POSTS_MS };
afterEach(() => { Object.assign(POSTS_MS, waits); });

/** A draft Maya wrote: she may send it for approval, but not schedule or publish it. */
const draft = (change = {}) => postOf(5, { canPublish: false, canSchedule: false, canSubmit: true, canDelete: true, canReturn: false, canWithdraw: false, ...change });
/** What someone who publishes sees of a post that waits: read-only if they don't write posts. */
const waiting = (change = {}) => postOf(5, {
    status: "awaiting_approval", canEdit: false, canPublish: true, canSchedule: true, canReturn: true, canSubmit: false, canWithdraw: false, canDelete: false,
    submittedBy: { id: 7, name: "Maya" }, submittedAt: "2026-12-02T11:00:00Z", scheduledAt: "2026-12-18T07:00:00Z", ...change,
});
const scheduled = (change = {}) => postOf(5, {
    status: "scheduled", scheduledAt: "2099-12-18T07:00:00Z", canEdit: true, canPublish: false, canSchedule: false, canSubmit: true, canReturn: false, canWithdraw: true, canDelete: false,
    approvedBy: { id: 1, name: "Rana" }, approvedAt: "2026-12-02T12:00:00Z", ...change,
});
const dialogOf = async (name: string) => await screen.findByRole("dialog", { name });

describe("what the post's flags show", () => {
    it("shows a drafter only what a draft allows, and a publisher the steps of a waiting post", async () => {
        const mine = livePost(draft());
        ask("/social/posts/5", maya, servedOptions(), ...mine.handlers);
        await screen.findByRole("button", { name: "Send for approval" });
        expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();
        for (const name of ["Schedule", "Change time", "Publish now", "Send back", "Back to drafts"]) expect(screen.queryByRole("button", { name })).toBeNull();
    });

    it("hides each button the post doesn't allow, for a super admin as well", async () => {
        ask("/social/posts/5", boss, servedOptions(), ...livePost(draft({ canDelete: false })).handlers);
        await screen.findByRole("button", { name: "Send for approval" });
        expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Publish now" })).toBeNull();
    });

    it("gives someone who only publishes the post to read, with Schedule, Send back and Publish now", async () => {
        ask("/social/posts/5", boss, ...livePost(waiting()).handlers);
        expect(await screen.findByText("Awaiting approval · sent by Maya · asked for Dec 18, 2026, 9:00 AM")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
        expect(screen.queryByLabelText("Text")).toBeNull();
        expect(screen.getByRole("button", { name: "Schedule" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Send back" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Publish now" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Send for approval" })).toBeNull();
    });

    it("keeps a waiting or scheduled post on the form for someone who writes posts, with the status in words", async () => {
        ask("/social/posts/5", maya, servedOptions(), ...livePost(scheduled()).handlers);
        expect(await screen.findByText("Scheduled for Dec 18, 2099, 9:00 AM · approved by Rana")).toBeInTheDocument();
        expect(screen.getByLabelText("Text")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Back to drafts" })).toBeInTheDocument();
    });

    it("says a post Proton scheduled waits for approval, and offers Back to drafts", async () => {
        const viaProton = scheduled({ scheduledWithNotice: true, approvedBy: null, approvedAt: null, submittedBy: { id: 7, name: "Maya Demo" } });
        ask("/social/posts/5", maya, servedOptions(), ...livePost(viaProton).handlers);
        expect(await screen.findByText("Scheduled for Dec 18, 2099, 9:00 AM through Proton · asked by Maya Demo · waiting for approval: it goes out only once someone who publishes approves it")).toBeInTheDocument();
        expect(screen.getAllByRole("button", { name: "Back to drafts" })).toHaveLength(1);
        // whoever only drafts can't approve it
        expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    });

    it("lets someone who publishes approve a post Proton scheduled, keeping its time", async () => {
        const viaProton = livePost(scheduled({
            scheduledWithNotice: true, approvedBy: null, approvedAt: null, submittedBy: { id: 7, name: "Maya Demo" }, canPublish: true, canSchedule: true,
        }));
        ask("/social/posts/5", boss, servedOptions(), ...viaProton.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Approve" }));
        await waitFor(() => expect(viaProton.box.bodies).toEqual([{ step: "schedule", body: { scheduledAt: "2099-12-18T07:00:00Z" } }]));
    });

    it("says what time a draft asked for", async () => {
        ask("/social/posts/5", maya, servedOptions(), ...livePost(draft({ scheduledAt: "2026-12-18T07:00:00Z" })).handlers);
        expect(await screen.findByText("Time asked for: Dec 18, 2026, 9:00 AM")).toBeInTheDocument();
    });
});

describe("sending for approval", () => {
    it("saves what changed first, then asks for an optional time and sends none when it is left empty", async () => {
        const mine = livePost(draft());
        ask("/social/posts/5", maya, servedOptions(), ...mine.handlers);
        const text = await screen.findByLabelText("Text");
        await userEvent.type(text, "!");
        await userEvent.click(screen.getByRole("button", { name: "Send for approval" }));
        const dialog = await dialogOf("Send for approval");
        expect(mine.box.saved).toHaveLength(1);
        expect(mine.box.saved[0].body.caption).toBe("Our new villa is open!");
        expect(within(dialog).getByText("When would you like it to go out? Optional")).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Send for approval" }));
        await waitFor(() => expect(mine.box.bodies).toEqual([{ step: "submit", body: {} }]));
        expect(await screen.findByText("Sent for approval")).toBeInTheDocument();
        expect(await screen.findByText("Awaiting approval", { selector: "p" })).toBeInTheDocument();
    });

    it("sends the time asked for as a company time", async () => {
        const mine = livePost(draft());
        ask("/social/posts/5", maya, servedOptions(), ...mine.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Send for approval" }));
        const dialog = await dialogOf("Send for approval");
        const date = within(dialog).getByLabelText("Date");
        await userEvent.type(date, "2026-12-18");
        await userEvent.tab();
        await userEvent.click(within(dialog).getByRole("button", { name: "Send for approval" }));
        // 9:00 in Beirut
        await waitFor(() => expect(mine.box.bodies).toEqual([{ step: "submit", body: { scheduledAt: "2026-12-18T07:00:00.000Z" } }]));
        expect(mine.box.saved).toHaveLength(0);
    });

    it("stops with the problems when the saved post can't go out", async () => {
        const mine = livePost(draft());
        mine.box.problems = ["Instagram needs at least one picture."];
        ask("/social/posts/5", maya, servedOptions(), ...mine.handlers);
        await userEvent.type(await screen.findByLabelText("Text"), "!");
        await userEvent.click(screen.getByRole("button", { name: "Send for approval" }));
        expect(await screen.findByText(/It can't go out yet/)).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(mine.box.bodies).toEqual([]);
    });
});

describe("setting a time", () => {
    it("starts from the time asked for, and sends the instant of the company time", async () => {
        const theirs = livePost(waiting());
        ask("/social/posts/5", boss, ...theirs.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Schedule" }));
        const dialog = await dialogOf("Schedule");
        expect(within(dialog).getByLabelText("Date")).toHaveValue("Dec 18, 2026");
        await userEvent.click(within(dialog).getByRole("button", { name: "Schedule" }));
        await waitFor(() => expect(theirs.box.bodies).toEqual([{ step: "schedule", body: { scheduledAt: "2026-12-18T07:00:00.000Z" } }]));
        // the page now shows it scheduled, with the button to change the time
        expect(await screen.findByRole("button", { name: "Change time" })).toBeInTheDocument();
    });

    it("needs a date, and shows the API's refusal of a time under the field", async () => {
        const theirs = livePost(waiting({ scheduledAt: null }));
        ask("/social/posts/5", boss, ...theirs.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Schedule" }));
        const dialog = await dialogOf("Schedule");
        await userEvent.click(within(dialog).getByRole("button", { name: "Schedule" }));
        expect(within(dialog).getByText("Choose the date.")).toBeInTheDocument();
        expect(theirs.box.bodies).toEqual([]);

        theirs.box.refuseStep = refusedFields({ scheduledAt: ["Choose a time that hasn't passed."] });
        await userEvent.type(within(dialog).getByLabelText("Date"), "2026-12-18");
        await userEvent.tab();
        await userEvent.click(within(dialog).getByRole("button", { name: "Schedule" }));
        expect(await within(dialog).findByText("Choose a time that hasn't passed.")).toBeInTheDocument();
    });

    it("reads Change time on a scheduled post and starts from its time", async () => {
        const theirs = livePost(scheduled({ canEdit: false, canSchedule: true, canPublish: true, canSubmit: false, canWithdraw: true }));
        ask("/social/posts/5", boss, ...theirs.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Change time" }));
        const dialog = await dialogOf("Change time");
        expect(within(dialog).getByLabelText("Date")).toHaveValue("Dec 18, 2099");
        await userEvent.click(within(dialog).getByRole("button", { name: "Change time" }));
        await waitFor(() => expect(theirs.box.bodies).toHaveLength(1));
        expect(await screen.findByText("Time changed")).toBeInTheDocument();
    });

    it("carries the calendar's day into the window as its starting date", async () => {
        const mine = livePost(draft());
        ask("/social/posts/5?day=2099-01-05", maya, servedOptions(), ...mine.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Send for approval" }));
        expect(within(await dialogOf("Send for approval")).getByLabelText("Date")).toHaveValue("Jan 5, 2099");
    });
});

describe("sending back and taking back", () => {
    it("sends a waiting post back with a counted note", async () => {
        const theirs = livePost(waiting());
        ask("/social/posts/5", boss, ...theirs.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Send back" }));
        const dialog = await dialogOf("Send back");
        await userEvent.type(within(dialog).getByLabelText("Note"), "Shorter, please");
        expect(within(dialog).getByText("15/500")).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Send back" }));
        await waitFor(() => expect(theirs.box.bodies).toEqual([{ step: "return", body: { note: "Shorter, please" } }]));
        expect(await screen.findByText("Sent back")).toBeInTheDocument();
    });

    it("sends it back with no note too", async () => {
        const theirs = livePost(waiting());
        ask("/social/posts/5", boss, ...theirs.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Send back" }));
        await userEvent.click(within(await dialogOf("Send back")).getByRole("button", { name: "Send back" }));
        await waitFor(() => expect(theirs.box.bodies).toEqual([{ step: "return", body: { note: null } }]));
    });

    it("moves a waiting post back to drafts at once, and asks first for a scheduled one", async () => {
        const awaiting = livePost(draft({ status: "awaiting_approval", canWithdraw: true, canSubmit: true }));
        ask("/social/posts/5", maya, servedOptions(), ...awaiting.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Back to drafts" }));
        await waitFor(() => expect(awaiting.box.bodies.map((b) => b.step)).toEqual(["withdraw"]));
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("asks before taking a scheduled post back: it won't go out at its time", async () => {
        const theirs = livePost(scheduled());
        ask("/social/posts/5", maya, servedOptions(), ...theirs.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Back to drafts" }));
        const dialog = await dialogOf("Back to drafts?");
        expect(within(dialog).getByText("It won't go out at its time.")).toBeInTheDocument();
        expect(theirs.box.bodies).toEqual([]);
        await userEvent.click(within(dialog).getByRole("button", { name: "Back to drafts" }));
        await waitFor(() => expect(theirs.box.bodies.map((b) => b.step)).toEqual(["withdraw"]));
        expect(await screen.findByText("Back in drafts")).toBeInTheDocument();
    });
});

describe("saving a post that waits or is scheduled", () => {
    it("shows the API's message when the change would stop it going out, and says nothing was saved", async () => {
        const theirs = livePost(scheduled());
        theirs.box.refuse = { status: 422, body: { type: "business_rule", code: "social_post_not_ready", message: "This change would stop the post going out: Instagram needs a picture. Nothing was saved." } };
        ask("/social/posts/5", maya, servedOptions(), ...theirs.handlers);
        await userEvent.type(await screen.findByLabelText("Text"), "!");
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("This change would stop the post going out: Instagram needs a picture. Nothing was saved.")).toBeInTheDocument();
        expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    });

    it("says a scheduled post waits for approval again after someone who doesn't publish changes it", async () => {
        const theirs = livePost(scheduled());
        theirs.box.statusAfterSave = "awaiting_approval";
        ask("/social/posts/5", maya, servedOptions(), ...theirs.handlers);
        await userEvent.type(await screen.findByLabelText("Text"), "!");
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("Saved. It waits for approval again.")).toBeInTheDocument();
    });

    it("keeps a scheduled post scheduled for someone who publishes: a plain Saved", async () => {
        const theirs = livePost(scheduled({ canPublish: true, canSchedule: true }));
        theirs.box.statusAfterSave = "scheduled";
        ask("/social/posts/5", boss, servedOptions(), ...theirs.handlers);
        await userEvent.type(await screen.findByLabelText("Text"), "!");
        await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
        expect(screen.queryByText(/waits for approval again/)).toBeNull();
    });
});

describe("how often a post is asked for again", () => {
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

    it("doesn't ask every few seconds while a post is merely scheduled for later", async () => {
        POSTS_MS.poll = 25;
        const theirs = livePost(scheduled({ canEdit: false, scheduledAt: new Date(Date.now() + 3 * 3_600_000).toISOString() }));
        ask("/social/posts/5", boss, ...theirs.handlers);
        await screen.findByText(/Scheduled for/);
        const first = theirs.box.gets;
        await wait(300);
        expect(theirs.box.gets).toBe(first);
    });

    it("asks again while a post is going out, and while a scheduled time is near or has passed", async () => {
        POSTS_MS.poll = 25;
        for (const change of [
            { status: "publishing" as const, scheduledAt: null },
            { status: "scheduled" as const, scheduledAt: new Date(Date.now() + 60_000).toISOString() },
            { status: "scheduled" as const, scheduledAt: new Date(Date.now() - 60_000).toISOString() },
        ]) {
            const theirs = livePost(postOf(5, { ...change, canEdit: false, canPublish: false, canSchedule: false, canSubmit: false, canDelete: false, targets: [targetOf(10, "instagram", "feed", { status: "publishing" })] }));
            const view = ask("/social/posts/5", boss, ...theirs.handlers);
            await waitFor(() => expect(theirs.box.gets).toBeGreaterThanOrEqual(3));
            view.unmount?.();
        }
    });

    it("loads a post again when the live signal says a post changed", async () => {
        const theirs = livePost(scheduled({ canEdit: false }));
        ask("/social/posts/5", boss, ...theirs.handlers);
        await screen.findByText(/Scheduled for/);
        const before = theirs.box.gets;
        theirs.box.post = { ...theirs.box.post!, status: "published", scheduledAt: null, canWithdraw: false, publishedAt: "2026-12-04T10:00:00Z" };
        act(() => live.emit("social"));
        await waitFor(() => expect(theirs.box.gets).toBeGreaterThan(before));
        expect(await screen.findByText("Published")).toBeInTheDocument();
    });
});

describe("the posts list and approval", () => {
    const withCount = (count: number, rows = [summaryOf(1, { caption: "Needs a look", status: "awaiting_approval", scheduledAt: "2026-12-18T07:00:00Z" })], canPublish = true) => {
        const asked: URLSearchParams[] = [];
        const handler = http.get(postsPath, ({ request }) => {
            const params = new URL(request.url).searchParams;
            asked.push(params);
            return HttpResponse.json(params.get("pageSize") === "1" ? postsOf([], { totalCount: count, canPublish }) : postsOf(rows, { canPublish }));
        });
        return { asked, handler };
    };

    it("tells whoever publishes how many wait, from a count of their own, and applies the filter", async () => {
        const list = withCount(3);
        ask("/social/posts", boss, servedOptions(optionsOf()), list.handler);
        expect(await screen.findByText("3 posts wait for your approval")).toBeInTheDocument();
        expect(list.asked.some((p) => p.get("status") === "awaiting_approval" && p.get("pageSize") === "1")).toBe(true);
        await userEvent.click(screen.getByRole("button", { name: "Show them" }));
        await waitFor(() => expect(list.asked.at(-1)!.get("status")).toBe("awaiting_approval"));
        expect(screen.getByRole("button", { name: "Awaiting approval" })).toHaveAttribute("aria-pressed", "true");
    });

    it("says it for one post, and puts the filter right after All", async () => {
        ask("/social/posts", boss, withCount(1).handler);
        expect(await screen.findByText("1 post waits for your approval")).toBeInTheDocument();
        const status = screen.getByRole("group", { name: "Status" });
        expect(within(status).getAllByRole("button").slice(0, 2).map((b) => b.textContent)).toEqual(["All", "Awaiting approval"]);
    });

    it("shows no strip to someone who can't publish, or when nothing waits", async () => {
        const none = withCount(0);
        ask("/social/posts", boss, none.handler);
        await screen.findByText("Needs a look");
        expect(screen.queryByText(/wait for your approval|waits for your approval/)).toBeNull();
    });

    it("shows no strip, and asks no count, when the caller can't publish", async () => {
        const list = withCount(4, undefined, false);
        ask("/social/posts", maya, list.handler);
        await screen.findByText("Needs a look");
        expect(screen.queryByText(/wait for your approval/)).toBeNull();
        expect(list.asked.every((p) => p.get("pageSize") !== "1")).toBe(true);
    });

    it("shows the time asked for on a waiting post and the time set on a scheduled one", async () => {
        const list = withCount(0, [
            summaryOf(1, { caption: "Needs a look", status: "awaiting_approval", scheduledAt: "2026-12-18T07:00:00Z" }),
            summaryOf(2, { caption: "Set already", status: "scheduled", scheduledAt: "2026-12-19T07:00:00Z" }),
        ]);
        ask("/social/posts", maya, list.handler);
        expect(within((await screen.findByText("Needs a look")).closest("a") as HTMLElement).getByText(/Asked for Dec 18, 2026, 9:00 AM/)).toBeInTheDocument();
        expect(within(screen.getByText("Set already").closest("a") as HTMLElement).getByText(/Scheduled for Dec 19, 2026, 9:00 AM/)).toBeInTheDocument();
    });

    it("loads the list again when the live signal says a post changed", async () => {
        const live1 = livePosts(postsOf([summaryOf(1)]));
        ask("/social/posts", maya, live1.handler);
        await screen.findByText("Our new villa is open");
        const before = live1.box.asked.length;
        act(() => live.emit("social"));
        await waitFor(() => expect(live1.box.asked.length).toBeGreaterThan(before));
    });
});
