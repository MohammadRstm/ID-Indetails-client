import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { P } from "@/app/permissions/codes";
import { liveAnalytics } from "../analytics/analyticsTestKit";
import { campaignOf, campaignsOf, liveCampaigns } from "../campaigns/campaignsTestKit";
import { assetOf, libraryOf, servedLibrary } from "../library/libraryTestKit";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { POSTS_MS } from "./postsApi";
import {
    accountsOf, livePost, livePosts, mediaOf, optionsOf, postOf, postsOf, postsPath, refusedFields, servedOptions, summaryOf, targetOf,
} from "./postsTestKit";

const maya = personas.socialAdmin;
const boss = personas.superAdmin;
// someone given only the right to look
const viewer = withPermissions(personas.designAdmin, { grant: [P.SOCIAL_VIEW] });

const lobby = assetOf(1, "Lobby");
const facade = assetOf(2, "Facade at dusk");
const rooftop = assetOf(3, "Rooftop");
const pictures = servedLibrary(libraryOf([lobby, facade, rooftop]));

const waits = { poll: POSTS_MS.poll };
afterEach(() => { POSTS_MS.poll = waits.poll; });

const ask = renderApp;
const group = (name: string) => screen.getByRole("group", { name });

describe("the posts list", () => {
    const rows = [
        summaryOf(1, { caption: "Our new villa is open", status: "published", publishedAt: "2026-12-02T08:00:00Z", byProton: true,
            targets: [{ platform: "instagram", placement: "feed", status: "published" }, { platform: "facebook", placement: "story", status: "failed" }] }),
        summaryOf(2, { caption: "   ", pillar: null, thumbnailUrl: null, pictures: 0, targets: [{ platform: "facebook", placement: "feed", status: "pending" }] }),
        summaryOf(3, { caption: "Open day", status: "scheduled", scheduledAt: "2026-12-10T09:00:00Z" }),
    ];

    it("shows each post with its text, kind, places, status, date and writer", async () => {
        ask("/social/posts", maya, livePosts(postsOf(rows)).handler);
        expect(await screen.findByRole("heading", { name: "Posts" })).toBeInTheDocument();
        const published = (await screen.findByText("Our new villa is open")).closest("a") as HTMLElement;
        expect(published).toHaveAttribute("href", "/social/posts/1");
        expect(within(published).getByText("Projects")).toBeInTheDocument();
        expect(within(published).getByText("Instagram post · published")).toBeInTheDocument();
        expect(within(published).getByText("Facebook story · failed")).toBeInTheDocument();
        expect(within(published).getByText("Published")).toBeInTheDocument();
        expect(within(published).getByText(/Published Dec 2, 2026/)).toBeInTheDocument();
        expect(within(published).getByText(/Maya/)).toBeInTheDocument();
        expect(within(published).getByText("Proton")).toBeInTheDocument();
        expect(published.querySelector("img")).toHaveAttribute("src", "/api/content-store/thumbnails/1");

        // a draft with no text and no picture, and a scheduled one with its time
        const draft = screen.getByText("No text").closest("a") as HTMLElement;
        expect(within(draft).getByText("Facebook post")).toBeInTheDocument();
        expect(within(draft).getByText("Draft")).toBeInTheDocument();
        expect(within(draft).getByText(/Changed Dec 2, 2026/)).toBeInTheDocument();
        expect(draft.querySelector("img")).toBeNull();
        expect(within(screen.getByText("Open day").closest("a") as HTMLElement).getByText(/Scheduled for Dec 10, 2026/)).toBeInTheDocument();
    });

    it("marks a post Proton scheduled in place of the plain Proton mark, and only that one", async () => {
        const marked = [
            summaryOf(4, { caption: "Scheduled by Proton", status: "scheduled", scheduledAt: "2026-12-10T09:00:00Z", byProton: true, scheduledWithNotice: true }),
            summaryOf(5, { caption: "Written by Proton", byProton: true }),
            summaryOf(6, { caption: "Written by Maya" }),
        ];
        ask("/social/posts", maya, livePosts(postsOf(marked)).handler);
        const row = (text: string) => screen.getByText(text).closest("a") as HTMLElement;
        await screen.findByText("Scheduled by Proton");
        expect(within(row("Scheduled by Proton")).getByText("Proton scheduled it")).toBeInTheDocument();
        expect(within(row("Scheduled by Proton")).queryByText("Proton")).toBeNull();
        expect(within(row("Written by Proton")).getByText("Proton")).toBeInTheDocument();
        expect(within(row("Written by Proton")).queryByText("Proton scheduled it")).toBeNull();
        expect(within(row("Written by Maya")).queryByText(/Proton/)).toBeNull();
    });

    it("narrows to one status at a time, and says so when none match or there are none", async () => {
        const live = livePosts(postsOf(rows));
        ask("/social/posts", maya, live.handler);
        await screen.findByText("Open day");
        const status = screen.getByRole("group", { name: "Status" });
        expect(within(status).getAllByRole("button").map((b) => b.textContent)).toEqual(["All", "Awaiting approval", "Drafts", "Scheduled", "Published", "Partly published", "Failed"]);
        const last = () => live.box.asked[live.box.asked.length - 1];
        expect(last().has("status")).toBe(false);
        expect(last().get("pageSize")).toBe("30");

        live.box.posts = postsOf([]);
        await userEvent.click(within(status).getByRole("button", { name: "Failed" }));
        await waitFor(() => expect(last().get("status")).toBe("failed"));
        expect(await screen.findByText("No posts match")).toBeInTheDocument();

    });

    it("says so when there are no posts at all", async () => {
        ask("/social/posts", maya, livePosts(postsOf([])).handler);
        expect(await screen.findByText("No posts yet")).toBeInTheDocument();
        expect(screen.getByText("Write the first one with New post.")).toBeInTheDocument();
    });

    it("pages through the list", async () => {
        const live = livePosts(postsOf(rows, { totalCount: 70 }));
        ask("/social/posts", maya, live.handler);
        expect(await screen.findByText("1–30 of 70")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Next page" }));
        await waitFor(() => expect(live.box.asked[live.box.asked.length - 1].get("page")).toBe("2"));
    });

    it("offers New post to whoever writes posts, and nothing to change to someone who can only look", async () => {
        ask("/social/posts", maya, livePosts(postsOf(rows)).handler);
        expect(await screen.findByRole("link", { name: "New post" })).toHaveAttribute("href", "/social/posts/new");
    });

    it("gives a viewer the list with no write controls", async () => {
        ask("/social/posts", viewer, livePosts(postsOf(rows, { canManage: false })).handler);
        await screen.findByText("Open day");
        expect(screen.queryByRole("link", { name: "New post" })).toBeNull();
    });

    it("asks for fresh thumbnail links once when a picture fails to load", async () => {
        const live = livePosts(postsOf(rows));
        ask("/social/posts", maya, live.handler);
        const image = (await screen.findByText("Open day")).closest("a")!.querySelector("img") as HTMLImageElement;
        expect(live.box.asked).toHaveLength(1);
        fireEvent.error(image);
        await waitFor(() => expect(live.box.asked).toHaveLength(2));
        fireEvent.error(image);
        await new Promise((resolve) => setTimeout(resolve, 80));
        expect(live.box.asked).toHaveLength(2);
    });
});

describe("writing a post", () => {
    const fresh = () => ({ saved: livePost(null), options: servedOptions() });

    it("counts the text, offers the kinds of content in use, and holds a banner while social media isn't connected", async () => {
        ask("/social/posts/new", maya, servedOptions(optionsOf({ configured: false })), pictures, ...livePost(null).handlers);
        expect(await screen.findByText(/Social media isn't connected yet, so posts can be written but not sent/)).toBeInTheDocument();
        await userEvent.type(screen.getByLabelText("Text"), "Hello");
        expect(screen.getByText("5 characters")).toBeInTheDocument();
        const kind = screen.getByLabelText("Kind of content");
        expect(Array.from(document.querySelectorAll("#post-pillars option")).map((o) => o.getAttribute("value"))).toEqual(["Projects", "Team"]);
        await userEvent.type(kind, "Projects");
        expect(screen.getByText("8/40")).toBeInTheDocument();
        // nothing has been saved: no checks yet, and no way to publish
        expect(screen.getByText("Save the draft to check it.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Publish now" })).toBeNull();
    });

    it("picks pictures from the library, marks the ones already in the post, puts them in order and describes them", async () => {
        const { saved, options } = fresh();
        ask("/social/posts/new", maya, options, pictures, ...saved.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
        let picker = await screen.findByRole("dialog", { name: "Add pictures" });
        expect(await within(picker).findByRole("checkbox", { name: "Lobby" })).toBeInTheDocument();
        await userEvent.click(within(picker).getByRole("checkbox", { name: "Lobby" }));
        await userEvent.click(within(picker).getByRole("checkbox", { name: "Facade at dusk" }));
        await userEvent.click(within(picker).getByRole("button", { name: "Add 2 pictures" }));

        const strip = screen.getByRole("list", { name: "Pictures, in the order they go out" });
        expect(within(strip).getAllByRole("listitem").map((li) => li.querySelector(".post-pic-name")?.textContent)).toEqual(["1. Lobby", "2. Facade at dusk"]);
        expect(screen.getByText("2 / 20")).toBeInTheDocument();
        expect(within(strip).getAllByText("It is read out to people who can't see the picture.")).toHaveLength(2);

        await userEvent.click(screen.getByRole("button", { name: "Move Lobby later" }));
        expect(within(strip).getAllByRole("listitem").map((li) => li.querySelector(".post-pic-name")?.textContent)).toEqual(["1. Facade at dusk", "2. Lobby"]);
        expect(screen.getByRole("button", { name: "Move Facade at dusk earlier" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Move Lobby later" })).toBeDisabled();
        await userEvent.type(screen.getByRole("textbox", { name: "Description of Lobby" }), "The lobby");

        // a picture in the post is marked, and not offered twice
        await userEvent.click(screen.getByRole("button", { name: "Add pictures" }));
        picker = await screen.findByRole("dialog", { name: "Add pictures" });
        const taken = await within(picker).findByRole("checkbox", { name: "Lobby" });
        expect(taken).toBeChecked();
        expect(taken).toBeDisabled();
        expect(within(picker).getAllByText("In this post")).toHaveLength(2);
        await userEvent.click(within(picker).getByRole("button", { name: "Cancel" }));

        await userEvent.click(screen.getByRole("button", { name: "Remove Facade at dusk" }));
        expect(screen.queryByText("2. Lobby")).toBeNull();
        expect(screen.getByText("1. Lobby")).toBeInTheDocument();
    });

    it("limits the pictures to what a post holds", async () => {
        const { saved } = fresh();
        const options = servedOptions(optionsOf({ limits: { ...optionsOf().limits, pictures: 2 } }));
        ask("/social/posts/new", maya, options, pictures, ...saved.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
        const picker = await screen.findByRole("dialog", { name: "Add pictures" });
        await userEvent.click(await within(picker).findByRole("checkbox", { name: "Lobby" }));
        await userEvent.click(within(picker).getByRole("checkbox", { name: "Facade at dusk" }));
        expect(within(picker).getByRole("checkbox", { name: "Rooftop" })).toBeDisabled();
        await userEvent.click(within(picker).getByRole("button", { name: "Add 2 pictures" }));
        expect(screen.getByRole("button", { name: "Add pictures" })).toBeDisabled();
    });

    it("ticks where it goes, gives a place its own text, and won't tick an account that needs attention", async () => {
        const accounts = [...accountsOf(), { id: 3, platform: "instagram" as const, name: "Old account", status: "needs_attention" as const, placements: ["feed" as const] }];
        ask("/social/posts/new", maya, servedOptions(optionsOf({ accounts })), pictures, ...livePost(null).handlers);
        await screen.findByRole("group", { name: "ID InDetails · Facebook" });
        const instagram = group("idindetails · Instagram");
        await userEvent.click(within(instagram).getByRole("checkbox", { name: "Post" }));
        await userEvent.click(within(group("ID InDetails · Facebook")).getByRole("checkbox", { name: "Story" }));

        const old = group("Old account · Instagram");
        expect(within(old).getByRole("checkbox", { name: "Post" })).toBeDisabled();
        expect(within(old).getByText(/Old account needs attention before anything can be posted to it/)).toBeInTheDocument();
        expect(within(old).getByRole("link", { name: "Open Accounts" })).toHaveAttribute("href", "/social/accounts");

        const own = group("Instagram post on idindetails");
        await userEvent.click(within(own).getByRole("switch", { name: "Its own text for the Instagram post" }));
        await userEvent.type(within(own).getByRole("textbox"), "Only for Instagram");
        expect(within(own).getByText("18/2200")).toBeInTheDocument();
        expect(within(group("Facebook story on ID InDetails")).getByRole("switch", { name: "Its own text for the Facebook story" })).toHaveAttribute("aria-checked", "false");
    });

    it("previews each place, counts against the platform's limits, and shows the pictures in the shape they go out in", async () => {
        const post = postOf(5, {
            caption: "Open house #villa #open @rami and more",
            media: [
                mediaOf(1, "Lobby", { feed: { x: 0, y: 0, cropWidth: 1000, cropHeight: 800, width: 1000, height: 800 } }),
                mediaOf(2, "Facade at dusk"), mediaOf(3, "Rooftop"),
            ],
            targets: [targetOf(10, "instagram", "feed"), targetOf(11, "instagram", "story")],
        });
        ask("/social/posts/5", maya, servedOptions(), pictures, ...livePost(post).handlers);
        const panel = await screen.findByRole("tabpanel", { name: "Preview of the Instagram post" });
        // the phone shows the account as Instagram writes it, and the caption with its hashtags and mentions as links
        expect(panel.querySelector(".phone-post-head strong")).toHaveTextContent("idindetails");
        expect(panel.querySelector(".phone-text")).toHaveTextContent("Open house #villa #open @rami and more");
        expect(within(panel).getByText("#villa")).toHaveClass("phone-tag");
        expect(within(panel).getByText("@rami")).toHaveClass("phone-tag");
        // the shape the API says it goes out in, shown whole, centred: nothing is worked out here
        const frame = panel.querySelector(".post-frame") as HTMLElement;
        expect(parseFloat(frame.style.aspectRatio)).toBe(1000 / 800);
        expect(within(panel).getByText("1 / 3")).toBeInTheDocument();
        await userEvent.click(within(panel).getByRole("button", { name: "Next picture" }));
        expect(within(panel).getByText("2 / 3")).toBeInTheDocument();
        expect(within(panel).getByRole("button", { name: "Previous picture" })).toBeEnabled();
        // the carousel's dots move to a picture too
        await userEvent.click(within(panel).getByRole("button", { name: "Picture 3" }));
        expect(within(panel).getByText("3 / 3")).toBeInTheDocument();
        // and a drag sideways on the picture pulls the one before it in, as a finger does
        const picture = panel.querySelector(".post-frame .phone-slide img") as HTMLElement;
        const drag = { pointerId: 1, button: 0, pointerType: "mouse", clientY: 100 };
        fireEvent.pointerDown(picture, { ...drag, clientX: 200 });
        fireEvent.pointerMove(picture, { ...drag, clientX: 300 });
        fireEvent.pointerUp(picture, { ...drag, clientX: 300 });
        expect(within(panel).getByText("2 / 3")).toBeInTheDocument();

        const counts = screen.getByRole("list", { name: "Counts" });
        expect(within(counts).getByText("Characters: 38 / 2,200")).toBeInTheDocument();
        expect(within(counts).getByText("Hashtags: 2 / 30")).toBeInTheDocument();
        expect(within(counts).getByText("Mentions: 1 / 20")).toBeInTheDocument();

        // a story is one picture in 9:16
        await userEvent.click(screen.getByRole("tab", { name: "Story" }));
        const story = await screen.findByRole("tabpanel", { name: "Preview of the Instagram story" });
        expect(parseFloat((story.querySelector(".post-frame") as HTMLElement).style.aspectRatio)).toBe(450 / 800);
        expect(within(story).queryByText(/ \/ 3/)).toBeNull();
        expect(screen.queryByRole("list", { name: "Counts" })).toBeNull();
    });

    it("says a text is over the limit, and shows an unsaved picture in its own shape with a note to save", async () => {
        const wide = assetOf(9, "Panorama", { width: 4000, height: 1000 });
        const options = servedOptions(optionsOf({ limits: { ...optionsOf().limits, instagramCaption: 10 } }));
        ask("/social/posts/new", maya, options, servedLibrary(libraryOf([wide])), ...livePost(null).handlers);
        await userEvent.type(await screen.findByLabelText("Text"), "Twelve chars");
        await userEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
        await userEvent.click(await within(await screen.findByRole("dialog")).findByRole("checkbox", { name: "Panorama" }));
        await userEvent.click(screen.getByRole("button", { name: "Add 1 picture" }));
        await userEvent.click(within(group("idindetails · Instagram")).getByRole("checkbox", { name: "Post" }));
        const panel = screen.getByRole("tabpanel");
        // only clamped to what Instagram's feed takes: 1.91 : 1
        expect(parseFloat((panel.querySelector(".post-frame") as HTMLElement).style.aspectRatio)).toBe(1.91);
        expect(screen.getByText("Save to see the checks.")).toBeInTheDocument();
        expect(screen.getByText(/Characters: 12 \/ 10/)).toHaveTextContent("over the limit");
    });

    it("saves with a POST the first time, then a PUT, and moves to the post's own address", async () => {
        const { saved, options } = fresh();
        ask("/social/posts/new", maya, options, pictures, ...saved.handlers);
        await userEvent.type(await screen.findByLabelText("Text"), "Hello");
        await userEvent.type(screen.getByLabelText("Kind of content"), "Team");
        await userEvent.click(screen.getByRole("button", { name: "Add pictures" }));
        await userEvent.click(await within(await screen.findByRole("dialog")).findByRole("checkbox", { name: "Lobby" }));
        await userEvent.click(screen.getByRole("button", { name: "Add 1 picture" }));
        await userEvent.type(screen.getByRole("textbox", { name: "Description of Lobby" }), "The lobby");
        await userEvent.click(within(group("idindetails · Instagram")).getByRole("checkbox", { name: "Post" }));
        await userEvent.click(within(group("ID InDetails · Facebook")).getByRole("checkbox", { name: "Story" }));
        await userEvent.click(within(group("Instagram post on idindetails")).getByRole("switch"));
        await userEvent.type(within(group("Instagram post on idindetails")).getByRole("textbox"), "Own words");
        expect(screen.getByText("Unsaved changes")).toBeInTheDocument();

        await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
        await waitFor(() => expect(location.pathname).toBe("/social/posts/12"));
        expect(saved.box.saved).toEqual([{
            method: "POST",
            body: {
                caption: "Hello", pillar: "Team", media: [{ assetId: 1, altText: "The lobby" }],
                targets: [{ accountId: 1, placement: "story", caption: null }, { accountId: 2, placement: "feed", caption: "Own words" }],
            },
        }]);
        await screen.findByRole("heading", { name: "Edit post" });
        expect(screen.queryByText("Unsaved changes")).toBeNull();

        await userEvent.type(screen.getByLabelText("Text"), "!");
        await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
        await waitFor(() => expect(saved.box.saved).toHaveLength(2));
        expect(saved.box.saved[1].method).toBe("PUT");
        expect(saved.box.saved[1].body.caption).toBe("Hello!");
    });

    it("shows the API's refusals by their fields", async () => {
        const { saved, options } = fresh();
        saved.box.refuse = refusedFields({
            caption: ["The text is too long."], pillar: ["Use a shorter kind of content."], media: ["A post holds at most 20 pictures."], targets: ["Choose at least one place to post to."],
        });
        ask("/social/posts/new", maya, options, pictures, ...saved.handlers);
        await userEvent.type(await screen.findByLabelText("Text"), "x");
        await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
        expect(await screen.findByText("The text is too long.")).toBeInTheDocument();
        expect(screen.getByText("Use a shorter kind of content.")).toBeInTheDocument();
        expect(screen.getByText("A post holds at most 20 pictures.")).toBeInTheDocument();
        expect(screen.getByText("Choose at least one place to post to.")).toBeInTheDocument();
        // an edit takes them off: they were about what was sent before
        await userEvent.type(screen.getByLabelText("Text"), "y");
        expect(screen.queryByText("The text is too long.")).toBeNull();
    });

    it("shows what the checks found in the API's words, and marks them stale once something changes", async () => {
        const post = postOf(5, { problems: ["Instagram post needs at least one picture."], warnings: ["One picture has no description for people who can't see it."] });
        ask("/social/posts/5", maya, servedOptions(), ...livePost(post).handlers);
        const problems = await screen.findByRole("region", { name: "Before this can go out" });
        expect(within(problems).getByText("Instagram post needs at least one picture.")).toBeInTheDocument();
        expect(within(screen.getByRole("region", { name: "Worth a look" })).getByText("One picture has no description for people who can't see it.")).toBeInTheDocument();
        expect(screen.queryByText("Save to check again.")).toBeNull();

        await userEvent.type(screen.getByLabelText("Text"), "!");
        expect(screen.getByText("Save to check again.")).toBeInTheDocument();
    });
});

describe("publishing", () => {
    const saved = (change = {}) => postOf(5, change);

    it("is left to whoever may publish: Maya sees no button, and a line saying who sends it", async () => {
        ask("/social/posts/5", maya, servedOptions(), ...livePost(saved({ canPublish: false })).handlers);
        await screen.findByRole("heading", { name: "Edit post" });
        expect(screen.queryByRole("button", { name: "Publish now" })).toBeNull();
        expect(screen.getByText("Someone who publishes sends this out.")).toBeInTheDocument();
    });

    it("offers it to a super admin, and says where it goes before it is sent", async () => {
        const live = livePost(saved({ targets: [targetOf(10, "facebook", "feed"), targetOf(11, "instagram", "story")] }));
        ask("/social/posts/5", boss, servedOptions(), ...live.handlers);
        expect(screen.queryByText("Someone who publishes sends this out.")).toBeNull();
        await userEvent.click(await screen.findByRole("button", { name: "Publish now" }));
        const confirm = await screen.findByRole("dialog", { name: "Publish now?" });
        expect(within(confirm).getByText(/This goes out now to: Facebook post, Instagram story\. Once it is out it can't be changed here, and Instagram posts can't be deleted from Hourline\./)).toBeInTheDocument();
        // nothing was changed, so nothing was saved first
        expect(live.box.saved).toHaveLength(0);
        await userEvent.click(within(confirm).getByRole("button", { name: "Not yet" }));
        expect(live.box.calls).toEqual([]);
    });

    it("saves unsaved changes first, and doesn't send a post the checks refuse", async () => {
        const live = livePost(saved());
        live.box.problems = ["Instagram post needs at least one picture."];
        ask("/social/posts/5", boss, servedOptions(), ...live.handlers);
        await userEvent.type(await screen.findByLabelText("Text"), "!");
        await userEvent.click(screen.getByRole("button", { name: "Publish now" }));
        await waitFor(() => expect(live.box.saved).toHaveLength(1));
        expect(live.box.saved[0].method).toBe("PUT");
        expect(await screen.findByText(/It can't go out yet/)).toBeInTheDocument();
        expect(within(screen.getByRole("region", { name: "Before this can go out" })).getByText("Instagram post needs at least one picture.")).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(live.box.calls).toEqual([]);
    });

    it("sends it once confirmed, then follows it read-only until it is out, with its link", async () => {
        POSTS_MS.poll = 30;
        const live = livePost(saved({ targets: [targetOf(10, "instagram", "feed")] }));
        live.box.next = saved({
            status: "publishing", canEdit: false, canPublish: false, targets: [targetOf(10, "instagram", "feed", { status: "publishing" })],
        });
        ask("/social/posts/5", boss, servedOptions(), ...liveAnalytics().handlers, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Publish now" }));
        await userEvent.click(within(await screen.findByRole("dialog", { name: "Publish now?" })).getByRole("button", { name: "Publish now" }));

        // read-only now: the same page, with where it went
        const where = await screen.findByRole("list", { name: "Where it went" });
        expect(within(where).getByText("Going out")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
        expect(screen.queryByLabelText("Text")).toBeNull();
        expect(screen.getByText("Our new villa is open")).toBeInTheDocument();
        expect(screen.getByText("The lobby at dusk")).toBeInTheDocument();

        // it is asked again until it settles
        live.box.post = saved({
            status: "published", canEdit: false, canPublish: false, publishedAt: "2026-12-03T10:00:00Z",
            targets: [targetOf(10, "instagram", "feed", { status: "published", permalink: "https://www.instagram.com/p/abc/", publishedAt: "2026-12-03T10:00:00Z" })],
        });
        const view = await screen.findByRole("link", { name: "View on Instagram" });
        expect(view).toHaveAttribute("href", "https://www.instagram.com/p/abc/");
        expect(view).toHaveAttribute("target", "_blank");
        expect(view).toHaveAttribute("rel", "noreferrer");
        expect(within(screen.getByRole("list", { name: "Where it went" })).getByText("Published")).toBeInTheDocument();
        const settled = live.box.calls.length;
        await new Promise((resolve) => setTimeout(resolve, 120));
        expect(live.box.calls.length).toBe(settled);
    });

    it("shows what the API answers when it won't send", async () => {
        const live = livePost(saved());
        ask("/social/posts/5", boss, servedOptions(),
            http.post(`${postsPath}/:id/publish`, () => HttpResponse.json({ type: "unavailable", code: "social_not_configured", message: "Social media isn't connected yet." }, { status: 503 })),
            ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Publish now" }));
        await userEvent.click(within(await screen.findByRole("dialog", { name: "Publish now?" })).getByRole("button", { name: "Publish now" }));
        expect(await screen.findByText("Social media isn't connected yet.")).toBeInTheDocument();
    });
});

describe("how a post went", () => {
    const partly = (change = {}) => postOf(6, {
        status: "partly_published", canEdit: false, canPublish: false, canRetry: true, canDelete: false, canSubmit: false, canSchedule: false,
        targets: [
            targetOf(10, "instagram", "feed", { status: "published", permalink: "https://www.instagram.com/p/abc/", publishedAt: "2026-12-03T10:00:00Z" }),
            targetOf(11, "facebook", "feed", { status: "failed", errorMessage: "The Page token was refused." }),
        ],
        ...change,
    });

    it("lists each place with how it stands, its link and what went wrong, and sends the failed ones again", async () => {
        const live = livePost(partly());
        live.box.next = partly({ status: "publishing", canRetry: false, targets: [targetOf(10, "instagram", "feed", { status: "published" }), targetOf(11, "facebook", "feed", { status: "pending" })] });
        ask("/social/posts/6", boss, servedOptions(), ...liveAnalytics().handlers, ...live.handlers);
        const where = await screen.findByRole("list", { name: "Where it went" });
        const instagram = within(where).getByRole("group", { name: "Instagram post on idindetails" });
        expect(within(instagram).getByText("Published")).toBeInTheDocument();
        expect(within(instagram).getByRole("link", { name: "View on Instagram" })).toHaveAttribute("href", "https://www.instagram.com/p/abc/");
        const facebook = within(where).getByRole("group", { name: "Facebook post on ID InDetails" });
        expect(within(facebook).getByText("Failed")).toBeInTheDocument();
        expect(within(facebook).getByText("The Page token was refused.")).toBeInTheDocument();
        expect(within(facebook).queryByRole("link")).toBeNull();

        await userEvent.click(screen.getByRole("button", { name: "Send the failed ones again" }));
        await waitFor(() => expect(live.box.calls).toContain("retry"));
        await waitFor(() => expect(screen.queryByRole("button", { name: "Send the failed ones again" })).toBeNull());
    });

    it("keeps the retry to whoever may send: the post's own flag decides", async () => {
        ask("/social/posts/6", maya, servedOptions(), ...liveAnalytics().handlers, ...livePost(partly({ canRetry: false, canPublish: false })).handlers);
        await screen.findByRole("list", { name: "Where it went" });
        expect(screen.queryByRole("button", { name: /Send/ })).toBeNull();
    });

    it("lets whoever publishes settle a place nobody could tell, either way", async () => {
        const unsure = () => postOf(7, {
            status: "partly_published", canEdit: false, targets: [targetOf(10, "facebook", "feed", { status: "unknown", errorMessage: "No answer came back. Look at the Page." })],
        });
        const live = livePost(unsure());
        live.box.next = postOf(7, { status: "published", canEdit: false, targets: [targetOf(10, "facebook", "feed", { status: "published" })] });
        ask("/social/posts/7", boss, servedOptions(), ...liveAnalytics().handlers, ...live.handlers);
        const target = await screen.findByRole("group", { name: "Facebook post on ID InDetails" });
        expect(within(target).getByText("Not sure")).toBeInTheDocument();
        expect(within(target).getByText("No answer came back. Look at the Page.")).toBeInTheDocument();
        await userEvent.click(within(target).getByRole("button", { name: "It is there" }));
        await waitFor(() => expect(live.box.calls).toEqual(['resolve 10 {"published":true}']));
        await waitFor(() => expect(screen.queryByRole("button", { name: "It is there" })).toBeNull());
    });

    it("sends the other answer when it isn't there, and shows the buttons to nobody else", async () => {
        const unsure = () => postOf(7, {
            status: "partly_published", canEdit: false, targets: [targetOf(10, "facebook", "feed", { status: "unknown" })],
        });
        const live = livePost(unsure());
        ask("/social/posts/7", boss, servedOptions(), ...liveAnalytics().handlers, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "It isn't there" }));
        await waitFor(() => expect(live.box.calls).toEqual(['resolve 10 {"published":false}']));
    });

    it("shows a maker without the right to publish the place as not sure, with no way to settle it", async () => {
        const post = postOf(7, { status: "partly_published", canEdit: false, canPublish: false, targets: [targetOf(10, "facebook", "feed", { status: "unknown" })] });
        ask("/social/posts/7", maya, servedOptions(), ...liveAnalytics().handlers, ...livePost(post).handlers);
        expect(await screen.findByText("Not sure")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "It is there" })).toBeNull();
    });

    it("edits a failed post back into a draft, with what went wrong shown above the form", async () => {
        const failed = postOf(8, {
            status: "failed", canRetry: true, targets: [targetOf(10, "instagram", "feed", { status: "failed", errorMessage: "Instagram refused the picture." })],
        });
        const live = livePost(failed);
        ask("/social/posts/8", boss, servedOptions(), ...liveAnalytics().handlers, ...live.handlers);
        const where = await screen.findByRole("list", { name: "Where it went" });
        expect(within(where).getByText("Instagram refused the picture.")).toBeInTheDocument();
        expect(screen.getByLabelText("Text")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Send again" })).toBeInTheDocument();

        await userEvent.type(screen.getByLabelText("Text"), "!");
        await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
        await waitFor(() => expect(live.box.saved).toHaveLength(1));
        // saving made it a draft: the failure is no longer shown above it
        await waitFor(() => expect(screen.queryByRole("list", { name: "Where it went" })).toBeNull());
        expect(screen.getByText("Draft")).toBeInTheDocument();
    });

    it("shows a picture whose files have left storage", async () => {
        const post = postOf(9, { status: "published", canEdit: false, media: [mediaOf(1, "Lobby", { available: false, thumbnailUrl: null })], targets: [targetOf(10, "instagram", "feed", { status: "published" })] });
        ask("/social/posts/9", maya, servedOptions(), ...livePost(post).handlers);
        expect(await screen.findByText("Its files have left storage")).toBeInTheDocument();
        expect(screen.getByText("No description")).toBeInTheDocument();
    });

    it("gives a viewer the post to read, with nothing to change", async () => {
        ask("/social/posts/5", viewer, ...livePost(postOf(5, { canEdit: false, canPublish: false, canDelete: false, canSubmit: false, canSchedule: false })).handlers);
        expect(await screen.findByText("Our new villa is open")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
        for (const name of ["Send for approval", "Schedule", "Send back", "Back to drafts"]) expect(screen.queryByRole("button", { name })).toBeNull();
        expect(screen.queryByRole("button", { name: "Publish now" })).toBeNull();
        expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    });

    it("says so for a post that isn't there", async () => {
        ask("/social/posts/99", maya, ...livePost(null).handlers);
        expect(await screen.findByText("Post not found")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Back to posts" })).toHaveAttribute("href", "/social/posts");
    });
});

describe("deleting a draft", () => {
    it("asks first, then goes back to the list", async () => {
        const live = livePost(postOf(5));
        ask("/social/posts/5", maya, servedOptions(), livePosts(postsOf([])).handler, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
        const confirm = await screen.findByRole("dialog", { name: "Delete this post?" });
        await userEvent.click(within(confirm).getByRole("button", { name: "Keep it" }));
        expect(live.box.calls).toEqual([]);
        await userEvent.click(screen.getByRole("button", { name: "Delete" }));
        await userEvent.click(within(await screen.findByRole("dialog", { name: "Delete this post?" })).getByRole("button", { name: "Delete" }));
        await waitFor(() => expect(location.pathname).toBe("/social/posts"));
        expect(live.box.calls).toEqual(["delete"]);
    });
});

describe("finding posts", () => {
    const rows = [summaryOf(1, { caption: "Our new villa is open" }), summaryOf(2, { caption: "Open day" })];

    it("sends the words typed, after a pause, and the platform chosen, and starts again from the first page", async () => {
        const live = livePosts(postsOf(rows));
        ask("/social/posts", maya, live.handler);
        await screen.findByText("Open day");
        const last = () => live.box.asked[live.box.asked.length - 1];
        expect(last().has("search")).toBe(false);
        expect(last().has("platform")).toBe(false);

        await userEvent.type(screen.getByRole("textbox", { name: "Search the text of the posts" }), "villa");
        await waitFor(() => expect(last().get("search")).toBe("villa"));
        expect(last().get("page")).toBe("1");

        const platform = screen.getByRole("group", { name: "Platform" });
        expect(within(platform).getAllByRole("button").map((b) => b.textContent)).toEqual(["All", "Facebook", "Instagram"]);
        await userEvent.click(within(platform).getByRole("button", { name: "Instagram" }));
        await waitFor(() => expect(last().get("platform")).toBe("instagram"));
        expect(last().get("search")).toBe("villa");
        // (All asks for nothing new: that page was read already)
        await userEvent.click(within(platform).getByRole("button", { name: "All" }));
        expect(within(platform).getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
    });

    it("says when nothing matches the search", async () => {
        const live = livePosts(postsOf(rows));
        ask("/social/posts", maya, live.handler);
        await screen.findByText("Open day");
        live.box.posts = postsOf([]);
        await userEvent.type(screen.getByRole("textbox", { name: "Search the text of the posts" }), "zzz");
        expect(await screen.findByText("No posts match")).toBeInTheDocument();
        expect(screen.queryByText("No posts yet")).toBeNull();
    });

    it("shows each place's logo beside its name", async () => {
        ask("/social/posts", maya, livePosts(postsOf([summaryOf(1, { caption: "Logos", targets: [{ platform: "instagram", placement: "feed", status: "pending" }] })])).handler);
        const mark = (await screen.findByText("Instagram post")).closest(".post-mark") as HTMLElement;
        expect(mark.querySelector('svg[data-platform="instagram"]')).toHaveAttribute("aria-hidden", "true");
    });
});

describe("the preview's two levels of tabs", () => {
    const post = () => postOf(5, {
        caption: "Open house",
        media: [mediaOf(1, "Lobby")],
        targets: [targetOf(10, "instagram", "reel"), targetOf(11, "instagram", "feed"), targetOf(12, "facebook", "story"), targetOf(13, "facebook", "feed")],
    });

    it("chooses the platform first, then the place on it, in the order post, story, reel", async () => {
        ask("/social/posts/5", maya, servedOptions(), pictures, ...livePost(post()).handlers);
        // it opens on the platform of the first place ticked
        await screen.findByRole("tabpanel", { name: "Preview of the Instagram post" });
        const tabs = (label: string) => within(screen.getByRole("tablist", { name: label })).getAllByRole("tab").map((t) => t.textContent);
        expect(tabs("Preview of")).toEqual(["Facebook", "Instagram"]);
        expect(tabs("Place")).toEqual(["Post", "Reel"]);

        await userEvent.click(screen.getByRole("tab", { name: "Facebook" }));
        expect(await screen.findByRole("tabpanel", { name: "Preview of the Facebook post" })).toBeInTheDocument();
        expect(tabs("Place")).toEqual(["Post", "Story"]);
        await userEvent.click(screen.getByRole("tab", { name: "Instagram" }));
        await userEvent.click(screen.getByRole("tab", { name: "Reel" }));
        expect(await screen.findByRole("tabpanel", { name: "Preview of the Instagram reel" })).toBeInTheDocument();
        // the phone shows the platform's app
        expect(screen.getByRole("tabpanel")).toHaveAttribute("data-platform", "instagram");
    });

    it("lays several pictures out as Facebook does, opens one full screen to move through them, and shows when it goes out", async () => {
        const fb = postOf(8, {
            scheduledAt: "2026-12-18T16:30:00Z",
            media: [mediaOf(1, "Lobby"), mediaOf(2, "Facade at dusk"), mediaOf(3, "Rooftop")],
            targets: [targetOf(11, "facebook", "feed")],
        });
        ask("/social/posts/8", maya, servedOptions(), pictures, ...livePost(fb).handlers);
        const panel = await screen.findByRole("tabpanel", { name: "Preview of the Facebook post" });
        expect(within(panel).getByText(/^Dec 18 at /)).toBeInTheDocument();
        expect(within(panel).getAllByRole("button", { name: /^Open picture/ })).toHaveLength(3);

        await userEvent.click(within(panel).getByRole("button", { name: "Open picture 2: Facade at dusk" }));
        expect(within(panel).getByText("2 / 3")).toBeInTheDocument();
        await userEvent.click(within(panel).getByRole("button", { name: "Next picture" }));
        expect(within(panel).getByText("3 / 3")).toBeInTheDocument();
        await userEvent.click(within(panel).getByRole("button", { name: "Close the picture" }));
        expect(within(panel).getAllByRole("button", { name: /^Open picture/ })).toHaveLength(3);
        // with no campaign, grey stand-ins fill the feed under it
        const feed = within(panel).getByLabelText("Other posts in the feed");
        expect(feed.querySelectorAll("article.stand")).toHaveLength(2);
    });

    it("fills the feed under the post with its campaign's other posts, the ones before it first", async () => {
        const inCampaign = postOf(8, {
            scheduledAt: "2026-12-18T16:30:00Z", campaign: { id: 4, name: "Palmeraie Riad" },
            media: [mediaOf(1, "Lobby")], targets: [targetOf(10, "instagram", "feed")],
        });
        const feedTarget = [{ platform: "instagram" as const, placement: "feed" as const, status: "pending" as const }];
        const campaign = campaignOf(4, "Palmeraie Riad", {
            posts: [
                summaryOf(8, { caption: "This one", scheduledAt: "2026-12-18T16:30:00Z", targets: feedTarget }),
                summaryOf(20, { caption: "The courtyard at noon", scheduledAt: "2026-12-11T16:30:00Z", targets: feedTarget }),
                summaryOf(21, { caption: "The garden gate", scheduledAt: "2026-12-25T16:30:00Z", targets: feedTarget }),
            ],
        });
        ask("/social/posts/8", maya, servedOptions(), pictures, ...livePost(inCampaign).handlers, ...liveCampaigns(campaignsOf([]), campaign).handlers);
        const panel = await screen.findByRole("tabpanel", { name: "Preview of the Instagram post" });
        const feed = within(panel).getByLabelText("Other posts in the feed");
        await waitFor(() => expect(feed.querySelectorAll("article")).toHaveLength(2));
        const posts = feed.querySelectorAll("article");
        expect(posts[0]).toHaveTextContent("The courtyard at noon");
        expect(posts[0]).toHaveTextContent("Dec 11");
        expect(posts[1]).toHaveTextContent("The garden gate");
    });

    it("still shows its platform's tab when the post goes to one platform only, with just the places chosen", async () => {
        const one = postOf(6, { media: [mediaOf(1, "Lobby")], targets: [targetOf(10, "instagram", "feed")] });
        ask("/social/posts/6", maya, servedOptions(), pictures, ...livePost(one).handlers);
        await screen.findByRole("tabpanel", { name: "Preview of the Instagram post" });
        expect(within(screen.getByRole("tablist", { name: "Preview of" })).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Instagram"]);
        expect(within(screen.getByRole("tablist", { name: "Place" })).getAllByRole("tab").map((t) => t.textContent)).toEqual(["Post"]);
    });
});

describe("the picture picker's names", () => {
    it("keeps a long name in its tile, with the whole name as its title", async () => {
        const long = assetOf(7, "Yamoussoukro Science Library (gallery picture)");
        ask("/social/posts/new", maya, servedOptions(), servedLibrary(libraryOf([long])), ...livePost(null).handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
        const dialog = await screen.findByRole("dialog", { name: "Add pictures" });
        const name = await within(dialog).findByText("Yamoussoukro Science Library (gallery picture)");
        expect(name).toHaveAttribute("title", "Yamoussoukro Science Library (gallery picture)");
        expect(name.closest(".lib-pick-row")).not.toBeNull();
    });
});
