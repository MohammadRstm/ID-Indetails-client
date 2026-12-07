import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assetOf, libraryOf, servedLibrary } from "../../library/libraryTestKit";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { livePost, liveRenders, mediaOf, postOf, refusedFields, servedOptions, settingsOf, targetOf } from "../postsTestKit";
import { dataUrlToBlob, fitWithin, nearestRatio, savedRatio, stateFromText, stateText } from "./editorRules";
import { seen } from "./editorSeen";

const control = vi.hoisted(() => ({ pictureFails: false }));

// the editor needs a real canvas, which jsdom hasn't: a stand-in takes its place, and the pictures are not really loaded
vi.mock("./EditorCanvas", async () => ({ default: (await import("./EditorStub")).default }));
vi.mock("./editorImages", async (original) => ({
    ...(await original<typeof import("./editorImages")>()),
    loadImage: vi.fn(async () => {
        if (control.pictureFails) throw new Error("no");
        return new Image();
    }),
    logoAddress: vi.fn(async () => "blob:logo"),
}));

const maya = personas.socialAdmin;
const ask = renderApp;
const pictures = servedLibrary(libraryOf([assetOf(1, "Lobby")]));
const edited = (url = "/api/content-store/renders/101-feed-edited") => ({ edited: true, url, width: 1080, height: 1350, sizeBytes: 1 });

beforeEach(() => { control.pictureFails = false; seen.props = null; });
afterEach(() => { vi.restoreAllMocks(); });

/** A draft with one picture going to the Instagram post and the Facebook story, served with the edited pictures. */
function served(post = postOf(5, { targets: [targetOf(10, "instagram", "feed"), targetOf(11, "facebook", "story")] })) {
    const saved = livePost(post);
    const renders = liveRenders(saved);
    return { saved, renders, handlers: [servedOptions(), pictures, ...renders.handlers, ...saved.handlers] };
}

const open = async (name: string) => userEvent.click(await screen.findByRole("button", { name }));

describe("Edit buttons", () => {
    it("are offered for each shape the post's places take", async () => {
        const { handlers } = served();
        ask("/social/posts/5", maya, ...handlers);
        expect(await screen.findByRole("button", { name: "Edit Lobby for feed" })).toBeEnabled();
        expect(screen.getByRole("button", { name: "Edit Lobby for story" })).toBeEnabled();
    });

    it("are offered only for the shape the places take", async () => {
        const { handlers } = served(postOf(5, { targets: [targetOf(11, "facebook", "story")] }));
        ask("/social/posts/5", maya, ...handlers);
        expect(await screen.findByRole("button", { name: "Edit Lobby for story" })).toBeEnabled();
        expect(screen.queryByRole("button", { name: "Edit Lobby for feed" })).toBeNull();
    });

    it("are off in a post that hasn't been saved, with a line saying to save it", async () => {
        const { handlers } = served();
        ask("/social/posts/new", maya, ...handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Add pictures" }));
        await userEvent.click(await within(await screen.findByRole("dialog")).findByRole("checkbox", { name: "Lobby" }));
        await userEvent.click(screen.getByRole("button", { name: "Add 1 picture" }));
        await userEvent.click(within(screen.getByRole("group", { name: "idindetails · Instagram" })).getByRole("checkbox", { name: "Post" }));
        expect(screen.getByRole("button", { name: "Edit Lobby for feed" })).toBeDisabled();
        expect(screen.getByText("Save the post first")).toBeInTheDocument();
    });

    it("aren't on a post the caller can't change", async () => {
        const { handlers } = served(postOf(5, { status: "published", canEdit: false }));
        ask("/social/posts/5", maya, ...handlers);
        await screen.findByText("Our new villa is open");
        expect(screen.queryByRole("button", { name: /^Edit Lobby/ })).toBeNull();
    });
});

describe("editing a picture", () => {
    it("opens the editor on the picture's working copy in the nearest feed shape, with the crop locked to the shapes a feed takes", async () => {
        const { handlers, renders } = served();
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        const editor = await screen.findByRole("dialog", { name: "Edit Lobby for the feed" });
        await within(editor).findByTestId("editor-stub");
        // 1,200 × 800 is nearest 1.91:1
        expect(seen.props).toMatchObject({ source: "/api/content-store/previews/1", shape: "feed", ratio: 1.91, state: null, logoUrl: null });
        const shapes = within(editor).getByRole("tablist", { name: "Shape of the picture" });
        expect(within(shapes).getAllByRole("tab").map((t) => t.textContent)).toEqual(["4:5", "1:1", "1.91:1"]);
        expect(renders.box.gets).toEqual([]);
    });

    it("fixes a story at 9:16, with no other shape to choose", async () => {
        const { handlers } = served();
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for story");
        const editor = await screen.findByRole("dialog", { name: "Edit Lobby for the story" });
        await within(editor).findByTestId("editor-stub");
        expect(seen.props).toMatchObject({ shape: "vertical", ratio: 9 / 16 });
        expect(within(editor).queryByRole("tablist")).toBeNull();
        expect(within(editor).getByText("9:16")).toBeInTheDocument();
    });

    it("starts the editor again in another shape when one is chosen, keeping what was done", async () => {
        const { handlers } = served();
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        await userEvent.click(await screen.findByRole("button", { name: "Mock change" }));
        await userEvent.click(screen.getByRole("tab", { name: "4:5" }));
        await waitFor(() => expect(seen.props?.ratio).toBe(0.8));
        expect(seen.props?.state).toMatchObject({ touched: true, adjustments: { crop: { ratio: 0.8 } } });
    });

    it("offers the company logo, and only that", async () => {
        const { handlers, saved } = served();
        saved.box.settings = settingsOf({ logo: { assetId: 9, name: "Logo", url: "https://files.example/logo.png", thumbnailUrl: null, width: 400, height: 200, linksExpireAt: "2099-01-01T00:00:00Z" } });
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        await screen.findByTestId("editor-stub");
        expect(seen.props?.logoUrl).toBe("blob:logo");
    });

    it("says so, and offers nothing to edit, when the picture can't be loaded", async () => {
        control.pictureFails = true;
        const { handlers } = served();
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        expect(await screen.findByText(/couldn't be opened for editing/)).toBeInTheDocument();
        expect(screen.queryByTestId("editor-stub")).toBeNull();
        await userEvent.click(within(screen.getByRole("dialog")).getAllByRole("button", { name: "Close" })[0]);
        await waitFor(() => expect(screen.queryByRole("dialog", { name: /Edit Lobby/ })).toBeNull());
    });

    it("carries on from the saved state of an edit made before", async () => {
        const post = postOf(5, { media: [mediaOf(1, "Lobby", { altText: "The lobby at dusk", feedRender: edited() })] });
        const { handlers, renders } = served(post);
        renders.box.details["101/feed"] = {
            shape: "feed", width: 1080, height: 1350, edited: true, url: "/api/content-store/renders/101-feed-edited", linksExpireAt: "2099-01-01T00:00:00Z",
            designState: JSON.stringify({ adjustments: { crop: { ratio: 1 } }, finetunes: ["Brightness"], imgSrc: "https://old.example/x.jpg" }),
        };
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        await screen.findByTestId("editor-stub");
        expect(renders.box.gets).toEqual(["101/feed"]);
        expect(seen.props?.ratio).toBe(1);
        // its own earlier picture address is left out: the editor starts from the picture the page just loaded
        expect(seen.props?.state).toEqual({ adjustments: { crop: { ratio: 1 } }, finetunes: ["Brightness"] });
    });

    it("starts again from the picture, and says so, when the saved state can't be read", async () => {
        const post = postOf(5, { media: [mediaOf(1, "Lobby", { altText: "The lobby at dusk", feedRender: edited() })] });
        const { handlers, renders } = served(post);
        renders.box.details["101/feed"] = {
            shape: "feed", width: 1080, height: 1350, edited: true, url: null, linksExpireAt: "2099-01-01T00:00:00Z", designState: "{not json",
        };
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        await screen.findByTestId("editor-stub");
        expect(seen.props?.state).toBeNull();
        expect(screen.getByText(/starts from the picture again/)).toBeInTheDocument();
    });

    it("sends the edit as a JPEG with the editor's state, and shows the post as the API answers it", async () => {
        const { handlers, renders } = served();
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        await userEvent.click(await screen.findByRole("button", { name: "Mock save" }));
        await waitFor(() => expect(renders.box.puts).toHaveLength(1));
        const sent = renders.box.puts[0];
        expect(sent).toMatchObject({ mediaId: 101, shape: "feed", fileType: "image/jpeg" });
        // the logo's picture can't be kept as an object, and the picture's own address runs out
        expect(JSON.parse(sent.designState!)).toEqual({ adjustments: { crop: { ratio: 0.8 } }, annotations: { watermark: { name: "Image", image: "logo" } } });
        expect(await screen.findByText("Picture saved")).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByRole("dialog", { name: /Edit Lobby/ })).toBeNull());
        // the strip marks the picture, and the preview shows the edit instead of the working copy
        expect(await screen.findByText("Edited for feed")).toBeInTheDocument();
        expect(screen.queryByText("Edited for story")).toBeNull();
        expect(screen.getByAltText("The lobby at dusk")).toHaveAttribute("src", "/api/content-store/renders/101-feed-edited");
    });

    it("says the post waits for approval again when a scheduled post is edited by someone who doesn't publish", async () => {
        const post = postOf(5, { status: "scheduled", scheduledAt: "2099-12-18T07:00:00Z", canPublish: false, targets: [targetOf(10, "instagram", "feed")] });
        const { handlers, renders } = served(post);
        renders.box.statusAfter = "awaiting_approval";
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        await userEvent.click(await screen.findByRole("button", { name: "Mock save" }));
        expect(await screen.findByText("Picture saved. The post waits for approval again.")).toBeInTheDocument();
    });

    it("shows the API's refusal, whether the shape or the post going out, and keeps the editor open", async () => {
        const { handlers, renders } = served();
        renders.box.refuse = refusedFields({ file: ["A feed picture's shape has to be between 4:5 (tall) and 1.91:1 (wide)."] });
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        await userEvent.click(await screen.findByRole("button", { name: "Mock save" }));
        expect(await screen.findByText(/A feed picture's shape has to be between/)).toBeInTheDocument();
        expect(screen.getByTestId("editor-stub")).toBeInTheDocument();

        renders.box.refuse = { status: 422, body: { type: "business_rule", code: "social_post_locked", message: "The post is going out and can't be changed." } };
        await userEvent.click(screen.getByRole("button", { name: "Mock save" }));
        expect(await screen.findByText("The post is going out and can't be changed.")).toBeInTheDocument();
        expect(screen.getByTestId("editor-stub")).toBeInTheDocument();
    });

    it("closes at once with nothing changed, and asks first when something was", async () => {
        const { handlers } = served();
        ask("/social/posts/5", maya, ...handlers);
        await open("Edit Lobby for feed");
        await screen.findByTestId("editor-stub");
        await userEvent.click(screen.getByRole("button", { name: "Close" }));
        await waitFor(() => expect(screen.queryByTestId("editor-stub")).toBeNull());

        await open("Edit Lobby for feed");
        await userEvent.click(await screen.findByRole("button", { name: "Mock change" }));
        await userEvent.click(screen.getByRole("button", { name: "Close" }));
        expect(await screen.findByText("Drop what you changed in this picture?")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
        expect(screen.getByTestId("editor-stub")).toBeInTheDocument();
        await userEvent.keyboard("{Escape}");
        await userEvent.click(await screen.findByRole("button", { name: "Drop changes" }));
        await waitFor(() => expect(screen.queryByTestId("editor-stub")).toBeNull());
    });
});

describe("an edited picture", () => {
    const withEdit = () => served(postOf(5, {
        media: [mediaOf(1, "Lobby", { altText: "The lobby at dusk", feedRender: edited() })],
        targets: [targetOf(10, "instagram", "feed"), targetOf(11, "facebook", "story")],
    }));

    it("is shown in the preview of the shape it was edited for, and the working copy in the other", async () => {
        const { handlers } = withEdit();
        ask("/social/posts/5", maya, ...handlers);
        expect(await screen.findByAltText("The lobby at dusk")).toHaveAttribute("src", "/api/content-store/renders/101-feed-edited");
        await userEvent.click(screen.getByRole("tab", { name: "Facebook" }));
        await userEvent.click(screen.getByRole("tab", { name: "Story" }));
        expect(screen.getByAltText("The lobby at dusk")).toHaveAttribute("src", "/api/content-store/previews/1");
    });

    it("goes back to the automatic fit once that is confirmed", async () => {
        const { handlers, renders } = withEdit();
        ask("/social/posts/5", maya, ...handlers);
        expect(await screen.findByText("Edited for feed")).toBeInTheDocument();
        await open("Use the automatic fit for Lobby in the feed");
        const window = await screen.findByRole("dialog", { name: "Use the automatic fit?" });
        // asked first: nothing is dropped yet
        expect(renders.box.deletes).toEqual([]);
        await userEvent.click(within(window).getByRole("button", { name: "Use the automatic fit" }));
        await waitFor(() => expect(renders.box.deletes).toEqual(["101/feed"]));
        expect(await screen.findByText("Edit removed")).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByText("Edited for feed")).toBeNull());
        expect(screen.getByAltText("The lobby at dusk")).toHaveAttribute("src", "/api/content-store/previews/1");
    });

    it("keeps the edit when the confirmation is declined, and shows the API's refusal", async () => {
        const { handlers, renders } = withEdit();
        renders.box.refuse = { status: 422, body: { type: "business_rule", code: "social_post_locked", message: "The post is going out and can't be changed." } };
        ask("/social/posts/5", maya, ...handlers);
        await open("Use the automatic fit for Lobby in the feed");
        await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Keep my edit" }));
        expect(renders.box.deletes).toEqual([]);
        await open("Use the automatic fit for Lobby in the feed");
        await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Use the automatic fit" }));
        expect(await screen.findByText("The post is going out and can't be changed.")).toBeInTheDocument();
        expect(screen.getByText("Edited for feed")).toBeInTheDocument();
    });
});

describe("the closing line", () => {
    const line = "ID InDetails · Beirut · #architecture";

    it("is added to the text on a paragraph of its own, once", async () => {
        const { handlers, saved } = served();
        saved.box.settings = settingsOf({ captionSignOff: line });
        ask("/social/posts/5", maya, ...handlers);
        const add = await screen.findByRole("button", { name: "Add closing line" });
        await userEvent.click(add);
        expect(screen.getByLabelText("Text")).toHaveValue(`Our new villa is open\n\n${line}`);
        expect(add).toBeDisabled();
        expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    });

    it("can be added to a place's own text", async () => {
        const { handlers, saved } = served();
        saved.box.settings = settingsOf({ captionSignOff: line });
        ask("/social/posts/5", maya, ...handlers);
        const own = within(await screen.findByRole("group", { name: "Instagram post on idindetails" }));
        await userEvent.click(own.getByRole("switch"));
        await userEvent.type(own.getByRole("textbox"), "Just for Instagram");
        await userEvent.click(own.getByRole("button", { name: "Add the closing line to the text for the Instagram post on idindetails" }));
        expect(own.getByRole("textbox")).toHaveValue(`Just for Instagram\n\n${line}`);
        expect(screen.getByLabelText("Text")).toHaveValue("Our new villa is open");
    });

    it("is not offered when the company has none", async () => {
        const { handlers } = served();
        ask("/social/posts/5", maya, ...handlers);
        await screen.findByLabelText("Text");
        await waitFor(() => expect(screen.queryByRole("button", { name: "Add closing line" })).toBeNull());
    });
});

describe("the editor's rules", () => {
    it("picks the feed shape nearest the picture's own, and fixes a story", () => {
        expect(nearestRatio("feed", 1000, 1500)).toBe(4 / 5);
        expect(nearestRatio("feed", 1000, 1000)).toBe(1);
        expect(nearestRatio("feed", 3000, 1000)).toBe(1.91);
        expect(nearestRatio("feed", null, null)).toBe(1);
        expect(nearestRatio("vertical", 1000, 1000)).toBe(9 / 16);
    });

    it("brings a size within 4096 pixels and leaves one that fits", () => {
        expect(fitWithin(8192, 4096)).toEqual({ width: 4096, height: 2048 });
        expect(fitWithin(3000, 5000)).toEqual({ width: 2458, height: 4096 });
        expect(fitWithin(1080, 1350)).toEqual({ width: 1080, height: 1350 });
    });

    it("reads a data address into a file of its own type", async () => {
        const blob = dataUrlToBlob("data:image/jpeg;base64,/9j/4AAQ");
        expect(blob.type).toBe("image/jpeg");
        expect(blob.size).toBe(6);
    });

    it("keeps the editor's state as text unless it is more than the API keeps, and reads it back", () => {
        expect(stateText({ a: 1 })).toBe('{"a":1}');
        expect(stateText({ big: "x".repeat(512_001) })).toBeNull();
        expect(stateFromText("[1]", null)).toBeNull();
        expect(stateFromText(null, null)).toBeNull();
        const logo = new Image();
        const kept = stateText({ annotations: { watermark: { image: logo }, text1: { name: "Text" } } })!;
        expect(stateFromText(kept, logo)).toEqual({ annotations: { watermark: { image: logo }, text1: { name: "Text" } } });
        // with no logo any more, its mark comes out
        expect(stateFromText(kept, null)).toEqual({ annotations: { text1: { name: "Text" } } });
        expect(savedRatio({ adjustments: { crop: { ratio: 1.9100001 } } })).toBe(1.91);
        expect(savedRatio({ adjustments: { crop: { ratio: 16 / 9 } } })).toBeNull();
    });
});
