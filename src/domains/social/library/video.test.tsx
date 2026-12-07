import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { addUploads, resetUploads, uploadRows } from "./uploads";
import type { SocialAssetDetail } from "./libraryApi";
import { assetOf, assetsPath, libraryOf, liveLibrary, servedLibrary, videoAssetOf } from "./libraryTestKit";
import { QueryClient } from "@tanstack/react-query";

const maya = personas.socialAdmin;
const extensions = ["jpg", "jpeg", "png", "webp", "mp4", "m4v", "mov"];
const withVideos = (items = [assetOf(1, "Lobby"), videoAssetOf(2, "Site walk")]) => libraryOf(items, { acceptedExtensions: extensions, maxVideoBytes: 1_073_741_824 });
const tile = (name: string) => screen.getByRole("button", { name: `Open ${name}` }).closest("li") as HTMLElement;

afterEach(() => { resetUploads(); });

describe("the upload queue and videos", () => {
    const accepts = { extensions, maxBytes: 67_108_864, maxVideoBytes: 1_073_741_824 };
    const fileOf = (name: string, size: number) => {
        const file = new File(["x"], name);
        Object.defineProperty(file, "size", { value: size });
        return file;
    };
    const refusals = () => uploadRows().map((r) => r.error);

    it("takes a video by its ending, and judges it against the video limit rather than the picture's", () => {
        addUploads(new QueryClient(), [fileOf("walk.mov", 500 * 1024 * 1024)], accepts);
        // 500 MB is over a picture's limit but within a video's: it is not refused
        expect(refusals()).toEqual([null]);
    });

    it("refuses a video over the video limit, and a picture over the picture limit", () => {
        addUploads(new QueryClient(), [fileOf("walk.mp4", 2_000_000_000), fileOf("lobby.png", 70 * 1024 * 1024)], accepts);
        expect(refusals()).toEqual(["A video can be at most 1 GB.", "A picture can be at most 64 MB."]);
    });

    it("refuses a video up front, in plain words, while the server takes none", () => {
        addUploads(new QueryClient(), [fileOf("walk.mp4", 1000)], { extensions: ["jpg", "jpeg", "png", "webp"], maxBytes: 67_108_864, maxVideoBytes: 0 });
        expect(refusals()).toEqual(["Videos aren't set up on the server yet, so only pictures can be added. Ask your administrator."]);
    });

    it("names the videos among what the library takes when they are, and refuses another file", () => {
        addUploads(new QueryClient(), [fileOf("setup.exe", 10)], accepts);
        expect(refusals()).toEqual(["The library takes JPEG, PNG and WebP pictures, and MP4 and MOV videos."]);
    });
});

describe("videos in the library page", () => {
    it("shows a video's tile with a play mark and its length, and a picture's without", async () => {
        renderApp("/social/library", maya, servedLibrary(withVideos()));
        const video = await screen.findByRole("button", { name: "Open Site walk" });
        expect(within(video).getByText("1:07")).toBeInTheDocument();
        expect(within(tile("Lobby")).queryByTitle("Video")).toBeNull();
        expect(screen.getByText("The pictures and videos your posts are made from.")).toBeInTheDocument();
        expect(screen.getByLabelText("Pictures or videos to add")).toHaveAttribute("accept", ".jpg,.jpeg,.png,.webp,.mp4,.m4v,.mov");
    });

    it("asks the API for one kind when the Videos choice is made, and offers no choice where the server takes none", async () => {
        const live = liveLibrary(withVideos());
        renderApp("/social/library", maya, live.handler);
        const kind = await screen.findByRole("group", { name: "Kind" });
        expect(within(kind).getAllByRole("button").map((b) => b.textContent)).toEqual(["All", "Pictures", "Videos"]);
        const last = () => live.box.asked[live.box.asked.length - 1];
        expect(last().has("kind")).toBe(false);
        await userEvent.click(within(kind).getByRole("button", { name: "Videos" }));
        await waitFor(() => expect(last().get("kind")).toBe("video"));
        await userEvent.click(within(kind).getByRole("button", { name: "Pictures" }));
        await waitFor(() => expect(last().get("kind")).toBe("photo"));
    });

    it("has no kind choice while the server takes no videos", async () => {
        renderApp("/social/library", maya, servedLibrary(libraryOf([assetOf(1, "Lobby")])));
        await screen.findByRole("button", { name: "Open Lobby" });
        expect(screen.queryByRole("group", { name: "Kind" })).toBeNull();
    });

    it("shows a video that is being prepared, or couldn't be, as a picture is", async () => {
        const preparing = videoAssetOf(3, "Drone", { status: "processing", thumbnailUrl: null });
        const broken = videoAssetOf(4, "Clip", { status: "failed", thumbnailUrl: null, failureNote: "A video has to be at least 3 seconds long." });
        renderApp("/social/library", maya, servedLibrary(withVideos([preparing, broken])));
        expect(await screen.findByText("Preparing…")).toBeInTheDocument();
        expect(screen.getByText("A video has to be at least 3 seconds long.")).toBeInTheDocument();
    });

    it("opens a video in a window with a player and nothing that is only for pictures", async () => {
        const walk = videoAssetOf(2, "Site walk", { hasOriginal: true });
        const detail: SocialAssetDetail = { asset: walk, workingUrl: "/api/content-store/videos/2.mp4", workingContentType: "video/mp4", linksExpireAt: "2099-01-01T00:00:00Z" };
        renderApp("/social/library?item=2", maya, servedLibrary(withVideos([walk])), http.get(`${assetsPath}/2`, () => HttpResponse.json(detail)));
        const window = await screen.findByRole("dialog", { name: "Site walk" });
        const player = window.querySelector("video") as HTMLVideoElement;
        expect(player).toHaveAttribute("src", "/api/content-store/videos/2.mp4");
        expect(player).toHaveAttribute("controls");
        expect(player).toHaveAttribute("preload", "metadata");
        expect(player).toHaveAttribute("poster", "/api/content-store/thumbnails/2");
        expect(window.querySelector("img")).toBeNull();
        expect(within(window).getByText("1:07")).toBeInTheDocument();
        expect(within(window).getByText("1080 × 1920 px")).toBeInTheDocument();
        expect(within(window).getByRole("button", { name: "Download" })).toBeInTheDocument();
        expect(within(window).getByRole("button", { name: "Download original" })).toBeInTheDocument();
        expect(within(window).getByRole("button", { name: "Delete" })).toBeInTheDocument();
        expect(within(window).queryByText(/logo|editor/i)).toBeNull();
    });
});
