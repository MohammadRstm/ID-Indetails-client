import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { P } from "@/app/permissions/codes";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { campaignOf, campaignsOf, liveCampaigns } from "../campaigns/campaignsTestKit";
import { refusedFields } from "../posts/postsTestKit";
import type { TaggedLinks } from "./linksApi";

const maya = personas.socialAdmin;
// someone given only the right to look
const viewer = withPermissions(personas.designAdmin, { grant: [P.SOCIAL_VIEW] });

/** GET /api/social/links as the API answers it: four links to the page asked for, and a refusal for a page that isn't a path. */
function liveLinks() {
    const box = { asked: [] as { campaignId: string | null; path: string | null }[] };
    const handler = http.get("/api/social/links", ({ request }) => {
        const url = new URL(request.url);
        const campaignId = url.searchParams.get("campaignId");
        const path = url.searchParams.get("path");
        box.asked.push({ campaignId, path });
        if (path && !path.startsWith("/")) {
            const refused = refusedFields({ path: ["Give the page as a path on the website, like /projects, at most 200 characters."] });
            return HttpResponse.json(refused.body, { status: refused.status });
        }
        const tag = campaignId ? `hl-c${campaignId}` : "hl-bio";
        const answer: TaggedLinks = {
            campaignId: campaignId ? Number(campaignId) : null, campaignName: campaignId ? "Villa Beirut opening" : null, path: path ?? "/", tag,
            links: (["facebook", "instagram"] as const).flatMap((platform) => [false, true].map((paid) => ({
                platform, paid,
                url: `https://id-indetails.com${path ?? "/"}?utm_source=${platform}&utm_medium=${paid ? "paid_social" : "social"}&utm_campaign=${tag}`,
            }))),
        };
        return HttpResponse.json(answer);
    });
    return { box, handler };
}

describe("a campaign's link to the website", () => {
    it("shows the API's tagged links for each platform, for any page asked for, and copies one", async () => {
        const user = userEvent.setup();
        const links = liveLinks();
        renderApp("/social/campaigns/3", viewer, ...liveCampaigns(campaignsOf([]), campaignOf(3, "Villa Beirut opening")).handlers, links.handler);
        await user.click(await screen.findByRole("button", { name: "Link to the website" }));

        const window = await screen.findByRole("dialog", { name: "Link to the website" });
        const instagram = await within(window).findByRole("region", { name: "Instagram" });
        expect(within(instagram).getByText("https://id-indetails.com/?utm_source=instagram&utm_medium=social&utm_campaign=hl-c3")).toBeInTheDocument();
        expect(within(instagram).getByText("https://id-indetails.com/?utm_source=instagram&utm_medium=paid_social&utm_campaign=hl-c3")).toBeInTheDocument();
        expect(within(window).getByRole("region", { name: "Facebook" })).toBeInTheDocument();
        expect(within(window).getByText(/A link in an Instagram caption can't be tapped/)).toBeInTheDocument();
        expect(links.box.asked[0]).toEqual({ campaignId: "3", path: null });

        await user.type(within(window).getByLabelText("Page of the website"), "/projects/villa-beirut");
        await user.click(within(window).getByRole("button", { name: "Show its links" }));
        expect(await within(window).findByText("https://id-indetails.com/projects/villa-beirut?utm_source=facebook&utm_medium=social&utm_campaign=hl-c3")).toBeInTheDocument();

        await user.click(within(window).getByRole("button", { name: "Copy the Facebook link for a post" }));
        expect(await screen.findByText("Link copied")).toBeInTheDocument();
        expect(await navigator.clipboard.readText()).toBe("https://id-indetails.com/projects/villa-beirut?utm_source=facebook&utm_medium=social&utm_campaign=hl-c3");
    });

    it("says the API's refusal under the page when it isn't a path on the website", async () => {
        const user = userEvent.setup();
        renderApp("/social/campaigns/3", maya, ...liveCampaigns(campaignsOf([]), campaignOf(3, "Villa Beirut opening")).handlers, liveLinks().handler);
        await user.click(await screen.findByRole("button", { name: "Link to the website" }));
        const window = await screen.findByRole("dialog", { name: "Link to the website" });
        await within(window).findByRole("region", { name: "Instagram" });
        await user.type(within(window).getByLabelText("Page of the website"), "https://elsewhere.example");
        await user.click(within(window).getByRole("button", { name: "Show its links" }));
        expect(await within(window).findByRole("alert")).toHaveTextContent("Give the page as a path on the website");
    });
});

describe("the link for the bio", () => {
    it("is offered on Accounts and asks for no campaign", async () => {
        const user = userEvent.setup();
        const links = liveLinks();
        renderApp("/social/accounts", viewer, links.handler,
            http.get("/api/social/connection", () => HttpResponse.json({ configured: false, checkedAt: null, accounts: [] })));
        await user.click(await screen.findByRole("button", { name: "Link for the bio" }));
        const window = await screen.findByRole("dialog", { name: "Link for the bio" });
        expect(await within(window).findByText("https://id-indetails.com/?utm_source=instagram&utm_medium=social&utm_campaign=hl-bio")).toBeInTheDocument();
        expect(links.box.asked[0]).toEqual({ campaignId: null, path: null });
    });
});
