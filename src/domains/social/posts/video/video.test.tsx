import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { P } from "@/app/permissions/codes";
import { libraryOf, servedLibrary, videoAssetOf, assetOf } from "../../library/libraryTestKit";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { POSTS_MS, type SocialPost } from "../postsApi";
import { livePost, liveVideo, mediaOf, postOf, postsPath, refusedFields, servedOptions, settingsOf, targetOf, videoMediaOf } from "../postsTestKit";

const maya = personas.socialAdmin;
const viewer = withPermissions(personas.designAdmin, { grant: [P.SOCIAL_VIEW] });
const ask = renderApp;
const logo = { assetId: 9, name: "Logo", url: "https://files.example/logo.png", thumbnailUrl: null, width: 400, height: 200, linksExpireAt: "2099-01-01T00:00:00Z" };
const library = servedLibrary(libraryOf([assetOf(1, "Lobby"), videoAssetOf(2, "Site walk")], { acceptedExtensions: ["jpg", "mp4"], maxVideoBytes: 1_000_000_000 }));
const cutOf = { start: 2, end: 30, fill: true, coverAt: 5, title: "Open day", logo: false };

/** A draft of one video (102), going to the Instagram reel, unless a test says otherwise. */
const videoPost = (video: NonNullable<SocialPost["media"][number]["video"]> | null = { state: "as_is", seconds: 67, cut: null, url: null }, change: Partial<SocialPost> = {}) =>
    postOf(5, { media: [videoMediaOf(2, "Site walk", { video })], targets: [targetOf(10, "instagram", "reel")], ...change });

const waits = { video: POSTS_MS.video };
afterEach(() => { POSTS_MS.video = waits.video; });

/** Gives the player a current moment: jsdom plays nothing, so the time is set on the element. */
function playerAt(seconds: number, within_: HTMLElement) {
    const player = within_.querySelector("video") as HTMLVideoElement;
    Object.defineProperty(player, "currentTime", { value: seconds, configurable: true, writable: true });
    return player;
}
const dialog = () => screen.getByRole("dialog", { name: "Cut video" });

describe("a video in the post's strip", () => {
    it("has no description and no picture editor, but a Cut video button and its length", async () => {
        const live = livePost(videoPost());
        ask("/social/posts/5", maya, servedOptions(), library, ...live.handlers);
        const strip = await screen.findByRole("list", { name: "Pictures, in the order they go out" });
        const item = within(strip).getAllByRole("listitem")[0];
        expect(within(item).getByText("1:07")).toBeInTheDocument();
        expect(within(item).queryByLabelText(/Description of/)).toBeNull();
        expect(within(item).queryByRole("button", { name: /Edit .* for/ })).toBeNull();
        expect(within(item).getByRole("button", { name: /Cut video/ })).toBeEnabled();
        expect(within(item).getByText("Goes out as it is.")).toBeInTheDocument();
    });

    it.each([
        ["to_fit", /It isn't 9:16: it will be set whole on a black background\. Cut it to fill the frame instead\./],
        ["processing", /Being made ready…/],
        ["ready", /Ready · 0:42 as it goes out/],
        ["failed", /Couldn't be made ready\. Save its cut again\./],
    ] as const)("says in a line that it is %s", async (state, line) => {
        const live = livePost(videoPost({ state, seconds: 42, cut: cutOf, url: state === "ready" ? "/api/content-store/renders/9.mp4" : null }));
        ask("/social/posts/5", maya, servedOptions(), library, ...live.handlers);
        expect(await screen.findByText(line)).toBeInTheDocument();
    });

    it("shows the API's problems about a video as they come", async () => {
        const live = livePost(videoPost(undefined, { problems: ["A video goes out on its own: take the pictures out of the post, or the video.", "Facebook reel: the video is 2:00 long, and at most 1:30 is taken. Cut it shorter."] }));
        ask("/social/posts/5", maya, servedOptions(), library, ...live.handlers);
        const checks = await screen.findByRole("region", { name: "Before this can go out" });
        expect(within(checks).getByText("A video goes out on its own: take the pictures out of the post, or the video.")).toBeInTheDocument();
        expect(within(checks).getByText("Facebook reel: the video is 2:00 long, and at most 1:30 is taken. Cut it shorter.")).toBeInTheDocument();
    });

    it("sends a video without a description when the post is saved", async () => {
        const live = livePost(videoPost());
        ask("/social/posts/5", maya, servedOptions(), library, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Save draft" }));
        await waitFor(() => expect(live.box.saved).toHaveLength(1));
        expect(live.box.saved[0].body.media).toEqual([{ assetId: 2, altText: null }]);
    });

    it("offers the library's videos when picking, with a play mark and the kind choice", async () => {
        const live = livePost(null);
        ask("/social/posts/new", maya, servedOptions(), library, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
        const picker = await screen.findByRole("dialog", { name: "Add pictures" });
        expect(await within(picker).findByRole("checkbox", { name: "Site walk" })).toBeInTheDocument();
        expect(within(picker).getByText("1:07")).toBeInTheDocument();
        expect(within(picker).getByRole("group", { name: "Kind" })).toBeInTheDocument();
        await userEvent.click(within(picker).getByRole("checkbox", { name: "Site walk" }));
        await userEvent.click(within(picker).getByRole("button", { name: "Add 1 picture" }));
        expect(await screen.findByRole("button", { name: "Cut video Site walk" })).toBeDisabled();
        expect(screen.queryByLabelText(/Description of Site walk/)).toBeNull();
    });
});

describe("reels as a place", () => {
    it("offers a Reel on each account and sends it as the place's placement", async () => {
        const live = livePost(null);
        ask("/social/posts/new", maya, servedOptions(), library, ...live.handlers);
        const instagram = (await screen.findByText("idindetails · Instagram")).closest("fieldset") as HTMLElement;
        expect(within(instagram).getAllByRole("checkbox").map((c) => c.parentElement?.textContent)).toEqual(["Post", "Story", "Reel"]);
        await userEvent.click(within(instagram).getByRole("checkbox", { name: "Reel" }));
        expect(screen.getByRole("group", { name: "Instagram reel on idindetails" })).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
        await waitFor(() => expect(live.box.saved).toHaveLength(1));
        expect(live.box.saved[0].body.targets).toEqual([{ accountId: 2, placement: "reel", caption: null }]);
    });

    it("names a reel in the posts list", async () => {
        ask("/social/posts", maya, http.get(postsPath, () => HttpResponse.json({
            items: [{ id: 1, status: "draft", caption: "Walk", pillar: null, scheduledAt: null, publishedAt: null, pictures: 1, thumbnailUrl: null, targets: [{ platform: "facebook", placement: "reel", status: "pending" }], byProton: false, createdBy: null, updatedAt: "2026-12-02T10:30:00Z" }],
            page: 1, pageSize: 30, totalCount: 1, canManage: true, canPublish: false, linksExpireAt: "2099-01-01T00:00:00Z",
        })));
        expect(await screen.findByText("Facebook reel")).toBeInTheDocument();
    });
});

describe("the preview of a video", () => {
    it("plays the library's copy, framed whole on black while its cut says nothing, and filling the frame when the cut says fill", async () => {
        const live = livePost(videoPost({ state: "processing", seconds: 28, cut: cutOf, url: null }));
        ask("/social/posts/5", maya, servedOptions(), library, ...live.handlers);
        const player = (await screen.findByLabelText("Preview of Site walk")) as HTMLVideoElement;
        expect(player).toHaveAttribute("src", "/api/content-store/videos/2.mp4");
        expect(player.muted).toBe(true);
        expect(player.style.objectFit).toBe("cover");
    });

    it("plays the made file once it is ready, and keeps a video with no fill whole", async () => {
        const live = livePost(videoPost({ state: "ready", seconds: 28, cut: { ...cutOf, fill: true }, url: "/api/content-store/renders/9.mp4" }));
        ask("/social/posts/5", maya, servedOptions(), library, ...live.handlers);
        const player = (await screen.findByLabelText("Preview of Site walk")) as HTMLVideoElement;
        expect(player).toHaveAttribute("src", "/api/content-store/renders/9.mp4");
        expect(player.style.objectFit).toBe("contain");
    });
});

describe("the cut window", () => {
    const open = async (post = videoPost(), settings = settingsOf({ logo })) => {
        const live = livePost(post);
        live.box.settings = settings;
        const video = liveVideo(live);
        ask("/social/posts/5", maya, servedOptions(), library, ...video.handlers, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Cut video Site walk" }));
        await screen.findByRole("dialog", { name: "Cut video" });
        return { live, video };
    };

    it("starts from the video's existing cut", async () => {
        await open(videoPost({ state: "ready", seconds: 28, cut: cutOf, url: "/x.mp4" }));
        expect(screen.getByLabelText("Start (seconds)")).toHaveValue(2);
        expect(screen.getByLabelText("End (seconds)")).toHaveValue(30);
        expect(screen.getByRole("radio", { name: "Fill the frame (crops the sides)" })).toBeChecked();
        expect(screen.getByLabelText("Title")).toHaveValue("Open day");
        expect(within(dialog()).getByText("0:05")).toBeInTheDocument();
        expect(screen.getByTestId("cut-frame")).toHaveClass("fill");
        expect(screen.getByRole("button", { name: "Remove the cut" })).toBeInTheDocument();
    });

    it("takes the player's moment for the start and the end, and tells the limits of the places", async () => {
        await open(videoPost(undefined, { targets: [targetOf(10, "instagram", "reel"), targetOf(11, "facebook", "reel"), targetOf(12, "facebook", "story")] }));
        const player = playerAt(12.34, dialog());
        await userEvent.click(screen.getByRole("button", { name: "Use the current moment as the start" }));
        expect(screen.getByLabelText("Start (seconds)")).toHaveValue(12.3);
        player.currentTime = 40;
        await userEvent.click(screen.getByRole("button", { name: "Use the current moment as the end" }));
        expect(screen.getByLabelText("End (seconds)")).toHaveValue(40);
        expect(within(dialog()).getByText(/The cut plays/)).toHaveTextContent("The cut plays 0:28 of the whole video's 1:07.");
        expect(within(dialog()).getByText(/Longest a place takes/)).toHaveTextContent("Instagram reel 15:00, Facebook reel 1:30, Facebook story 1:00");
        // the end can be cleared to mean "to the end"
        await userEvent.click(screen.getByRole("button", { name: "Keep it to the end" }));
        expect(screen.getByLabelText("End (seconds)")).toHaveValue(null);
    });

    it("keeps the cover to a moment inside the cut, counted from the cut's start, and can clear it", async () => {
        await open();
        await userEvent.clear(screen.getByLabelText("Start (seconds)"));
        await userEvent.type(screen.getByLabelText("Start (seconds)"), "10");
        const player = playerAt(4, dialog());
        await userEvent.click(screen.getByRole("button", { name: "Use the current moment as the cover" }));
        expect(await screen.findByText(/outside the part kept/)).toBeInTheDocument();
        expect(screen.getByText("No cover chosen")).toBeInTheDocument();
        player.currentTime = 16.5;
        await userEvent.click(screen.getByRole("button", { name: "Use the current moment as the cover" }));
        expect(await screen.findByText("0:07")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Clear the cover" }));
        expect(screen.getByText("No cover chosen")).toBeInTheDocument();
    });

    it("saves exactly the cut, with nulls for what is empty, and the strip then says it is being made ready", async () => {
        const { video } = await open();
        await userEvent.clear(screen.getByLabelText("Start (seconds)"));
        await userEvent.type(screen.getByLabelText("Start (seconds)"), "2.5");
        await userEvent.click(screen.getByRole("radio", { name: "Fill the frame (crops the sides)" }));
        await userEvent.type(screen.getByLabelText("Title"), "  Hello  ");
        await userEvent.click(screen.getByRole("checkbox", { name: "Show the company's logo" }));
        await userEvent.click(screen.getByRole("button", { name: "Save cut" }));
        await waitFor(() => expect(video.box.puts).toHaveLength(1));
        expect(video.box.puts[0]).toEqual({ mediaId: 102, body: { start: 2.5, end: null, fill: true, coverAt: null, title: "Hello", logo: true } });
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Cut video" })).toBeNull());
        expect(await screen.findByText("Being made ready…")).toBeInTheDocument();
    });

    it("disables Save for a cut that ends before it starts or is under the shortest, and counts the title", async () => {
        await open();
        const save = screen.getByRole("button", { name: "Save cut" });
        expect(save).toBeEnabled();
        await userEvent.type(screen.getByLabelText("End (seconds)"), "2");
        expect(save).toBeDisabled();
        expect(await screen.findByText("A cut has to be at least 3 seconds long.")).toBeInTheDocument();
        await userEvent.clear(screen.getByLabelText("End (seconds)"));
        await userEvent.type(screen.getByLabelText("Title"), "abc");
        expect(screen.getByText("3/60")).toBeInTheDocument();
        expect(save).toBeEnabled();
    });

    it("shows the API's refusals under their fields, and any other answer in the window", async () => {
        const { video } = await open();
        video.box.refuse = refusedFields({ start: ["The video is 1:07 long, so the cut has to start earlier."], title: ["Only left-to-right letters can be drawn."] });
        await userEvent.click(screen.getByRole("button", { name: "Save cut" }));
        expect(await screen.findByText("The video is 1:07 long, so the cut has to start earlier.")).toBeInTheDocument();
        expect(screen.getByText("Only left-to-right letters can be drawn.")).toBeInTheDocument();
        expect(screen.getByRole("dialog", { name: "Cut video" })).toBeInTheDocument();

        video.box.refuse = { status: 503, body: { type: "unavailable", code: "social_video_unavailable", message: "Videos can't be cut on this server yet.", errors: null } };
        await userEvent.click(screen.getByRole("button", { name: "Save cut" }));
        expect(await screen.findByText("Videos can't be cut on this server yet.")).toBeInTheDocument();
    });

    it("keeps the logo box off, with a hint, while the company has no logo", async () => {
        await open(videoPost(), settingsOf({ logo: null }));
        expect(screen.getByRole("checkbox", { name: "Show the company's logo" })).toBeDisabled();
        expect(await screen.findByText("The company has no logo yet. Choose one in Settings first.")).toBeInTheDocument();
    });

    it("removes the cut, which sends the DELETE and closes", async () => {
        const { video } = await open(videoPost({ state: "ready", seconds: 28, cut: cutOf, url: "/x.mp4" }));
        await userEvent.click(screen.getByRole("button", { name: "Remove the cut" }));
        await waitFor(() => expect(video.box.deletes).toEqual([102]));
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Cut video" })).toBeNull());
        expect(await screen.findByText("Goes out as it is.")).toBeInTheDocument();
    });

    it("isn't offered to someone who can't change the post", async () => {
        ask("/social/posts/5", viewer, servedOptions(), library, ...livePost(videoPost(undefined, { canEdit: false })).handlers);
        expect(await screen.findByText("Site walk", { exact: false })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Cut video/ })).toBeNull();
    });

    it("isn't offered on a picture", async () => {
        ask("/social/posts/5", maya, servedOptions(), library, ...livePost(postOf(5, { media: [mediaOf(1, "Lobby")] })).handlers);
        await screen.findByLabelText("Description of Lobby");
        expect(screen.queryByRole("button", { name: /Cut video/ })).toBeNull();
    });
});

describe("a video being made ready", () => {
    it("is asked for again until it is ready, and then not", async () => {
        POSTS_MS.video = 40;
        const live = livePost(videoPost({ state: "processing", seconds: 28, cut: cutOf, url: null }));
        ask("/social/posts/5", maya, servedOptions(), library, ...live.handlers);
        expect(await screen.findByText("Being made ready…")).toBeInTheDocument();
        await waitFor(() => expect(live.box.gets).toBeGreaterThanOrEqual(3));
        live.box.post = videoPost({ state: "ready", seconds: 28, cut: cutOf, url: "/api/content-store/renders/9.mp4" });
        expect(await screen.findByText(/Ready · 0:28/)).toBeInTheDocument();
        const after = live.box.gets;
        await new Promise((resolve) => setTimeout(resolve, 200));
        expect(live.box.gets).toBeLessThanOrEqual(after + 1);
    });
});
