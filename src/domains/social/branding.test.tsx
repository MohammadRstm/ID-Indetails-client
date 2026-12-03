import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { assetOf, libraryOf, servedLibrary } from "./library/libraryTestKit";
import { settingsOf } from "./posts/postsTestKit";
import type { SocialSettings } from "./socialApi";

const rana = personas.superAdmin;
const maya = personas.socialAdmin;
const path = "/social/settings?section=media";

const logo = { assetId: 4, name: "Company logo", url: "/api/content-store/previews/4", thumbnailUrl: "/api/content-store/thumbnails/4", width: 600, height: 300, linksExpireAt: "2099-01-01T00:00:00Z" };
const served = (s: SocialSettings) => http.get("/api/social/settings", () => HttpResponse.json(s));
const library = servedLibrary(libraryOf([assetOf(4, "Company logo"), assetOf(5, "Stamp")]));
const panel = async () => within((await screen.findByText("On your posts")).closest(".panel") as HTMLElement);

/** Keeps what the branding is saved with, and answers with the settings as they now are. */
function saves(now: SocialSettings, refuse?: object) {
    const sent: unknown[] = [];
    const handler = http.put("/api/social/settings/branding", async ({ request }) => {
        const body = (await request.json()) as { logoAssetId: number | null; captionSignOff: string | null };
        sent.push(body);
        if (refuse) return HttpResponse.json(refuse, { status: 400 });
        return HttpResponse.json({ ...now, captionSignOff: body.captionSignOff, logo: body.logoAssetId === 5 ? { ...logo, assetId: 5, name: "Stamp" } : body.logoAssetId === 4 ? logo : null });
    });
    return { sent, handler };
}

describe("Settings → On your posts", () => {
    it("shows the logo and the closing line, with the count against the most the API keeps", async () => {
        renderApp(path, rana, served(settingsOf({ logo, captionSignOff: "ID InDetails · Beirut" })));
        const on = await panel();
        expect(await on.findByText("Company logo")).toBeInTheDocument();
        expect(on.getByLabelText("Closing line")).toHaveValue("ID InDetails · Beirut");
        expect(on.getByText("21/500")).toBeInTheDocument();
        expect(on.getByRole("button", { name: "Choose from the library" })).toBeInTheDocument();
        expect(on.getByRole("button", { name: "Remove" })).toBeInTheDocument();
        expect(on.getByText(/A PNG with a see-through background works best/)).toBeInTheDocument();
    });

    it("says there is no logo when none is chosen, and has nothing to remove", async () => {
        renderApp(path, rana, served(settingsOf()));
        const on = await panel();
        expect(await on.findByText("No logo chosen")).toBeInTheDocument();
        expect(on.queryByRole("button", { name: "Remove" })).toBeNull();
    });

    it("is read-only without social:publish", async () => {
        renderApp(path, maya, served(settingsOf({ logo, captionSignOff: "Our line" })));
        const on = await panel();
        expect(await on.findByText("Company logo")).toBeInTheDocument();
        expect(on.getByLabelText("Closing line")).toBeDisabled();
        expect(on.queryByRole("button", { name: "Choose from the library" })).toBeNull();
        expect(on.queryByRole("button", { name: "Remove" })).toBeNull();
        expect(on.queryByRole("button", { name: "Save" })).toBeNull();
    });

    it("chooses a logo from the library and saves it with the closing line as it is", async () => {
        const { sent, handler } = saves(settingsOf({ captionSignOff: "Our line" }));
        renderApp(path, rana, served(settingsOf({ captionSignOff: "Our line" })), library, handler);
        const on = await panel();
        await userEvent.click(await on.findByRole("button", { name: "Choose from the library" }));
        const picker = within(await screen.findByRole("dialog", { name: "Choose the logo" }));
        await userEvent.click(await picker.findByRole("radio", { name: "Stamp" }));
        // one only: another takes its place
        await userEvent.click(picker.getByRole("radio", { name: "Company logo" }));
        expect(picker.getByRole("radio", { name: "Stamp" })).not.toBeChecked();
        await userEvent.click(picker.getByRole("radio", { name: "Stamp" }));
        await userEvent.click(picker.getByRole("button", { name: "Use as logo" }));
        expect(await on.findByText("Stamp")).toBeInTheDocument();
        await userEvent.click(on.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(sent).toEqual([{ logoAssetId: 5, captionSignOff: "Our line" }]));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
        await waitFor(() => expect(on.queryByRole("button", { name: "Save" })).toBeNull());
    });

    it("removes the logo, and clears the closing line when it is emptied", async () => {
        const { sent, handler } = saves(settingsOf({ logo, captionSignOff: "Our line" }));
        renderApp(path, rana, served(settingsOf({ logo, captionSignOff: "Our line" })), handler);
        const on = await panel();
        await userEvent.click(await on.findByRole("button", { name: "Remove" }));
        expect(on.getByText("No logo chosen")).toBeInTheDocument();
        await userEvent.clear(on.getByLabelText("Closing line"));
        await userEvent.click(on.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(sent).toEqual([{ logoAssetId: null, captionSignOff: null }]));
    });

    it("puts back what was there when a change is cancelled", async () => {
        renderApp(path, rana, served(settingsOf({ logo, captionSignOff: "Our line" })));
        const on = await panel();
        await userEvent.click(await on.findByRole("button", { name: "Remove" }));
        await userEvent.type(on.getByLabelText("Closing line"), " more");
        await userEvent.click(on.getByRole("button", { name: "Cancel" }));
        expect(on.getByText("Company logo")).toBeInTheDocument();
        expect(on.getByLabelText("Closing line")).toHaveValue("Our line");
        expect(on.queryByRole("button", { name: "Save" })).toBeNull();
    });

    it("says beside the field when the line is too long, and sends nothing", async () => {
        const { sent, handler } = saves(settingsOf());
        renderApp(path, rana, served(settingsOf({ maxSignOffLength: 10 })), handler);
        const on = await panel();
        await userEvent.type(await on.findByLabelText("Closing line"), "Twelve chars");
        expect(on.getByText("The closing line can be at most 10 characters.")).toBeInTheDocument();
        expect(on.getByRole("button", { name: "Save" })).toBeDisabled();
        expect(sent).toEqual([]);
    });

    it("shows the API's refusals under their fields", async () => {
        const { handler } = saves(settingsOf(), {
            type: "validation", code: "validation_failed", message: "One or more values are not valid.",
            errors: { logoAssetId: ["The logo has to be a picture that is ready."], captionSignOff: ["The closing line can't have only spaces."] },
        });
        renderApp(path, rana, served(settingsOf()), handler);
        const on = await panel();
        await userEvent.type(await on.findByLabelText("Closing line"), "Hello");
        await userEvent.click(on.getByRole("button", { name: "Save" }));
        expect(await on.findByText("The logo has to be a picture that is ready.")).toBeInTheDocument();
        expect(on.getByText("The closing line can't have only spaces.")).toBeInTheDocument();
    });
});
