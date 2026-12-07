import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { resetProton } from "@/domains/shared/proton/protonStore";
import { sseReply } from "@/domains/shared/proton/protonTesting";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { campaignsOf, summaryOfCampaign } from "./campaigns/campaignsTestKit";

const usage = { month: "2026-12-01", available: true, questionsAllowed: 300, questionsUsed: 3, questionsRemaining: 297, usedPct: 1, companyLimitReached: false, voiceAvailable: false };

const card = {
    id: "s1",
    tool: "propose_social_campaign",
    risk: "medium",
    target: null,
    preview: {
        title: "Plan 3 posts for Villa Beirut", changes: [{ label: "Campaign", before: null as string | null, after: "Villa Beirut opening" }, { label: "Posts", before: null as string | null, after: "3 drafts" }],
        note: "Proton only makes drafts: nothing is scheduled or published." as string | null, opensAfter: "the campaign" as string | null, confirm: "two_step", phrase: null as string | null,
        area: "social" as string | null, irreversible: false, reach: null as string | null,
    },
    expiresAt: "2099-01-01T00:00:00Z",
};

const reply = {
    conversationId: "c1", reply: "Here is a plan for Villa Beirut. Please check it.", refs: [], limited: false, usage, sources: [], uiCommands: [], choices: [], quickReplies: [],
    suggestions: [], pendingActions: [card], pendingAction: card, rolledOver: false,
};

afterEach(() => {
    resetProton();
    sessionStorage.clear();
    localStorage.clear();
});

describe("Proton's cards in the Social media area", () => {
    it("shows a social card with the area's name and its two steps, and the Campaigns page loads again once it is confirmed", async () => {
        const campaigns = { list: campaignsOf([]) };
        const sent: { path: string; body: unknown }[] = [];
        let asked: unknown = null;
        renderApp("/social/campaigns", personas.superAdmin,
            http.get("/api/social/campaigns", () => HttpResponse.json(campaigns.list)),
            http.get("/api/proton/usage", () => HttpResponse.json(usage)),
            http.get("/api/proton/briefing", () => HttpResponse.json({ items: [], more: 0 })),
            http.get("/api/proton/actions", () => HttpResponse.json([])),
            http.post("/api/proton/messages/stream", async ({ request }) => { asked = await request.json(); return sseReply(reply); }),
            http.post("/api/proton/actions/:id/:decision", async ({ request, params }) => {
                sent.push({ path: `${params.id}/${params.decision}`, body: await request.json() });
                // Proton made the campaign: the next time the Campaigns page asks, it is there
                campaigns.list = campaignsOf([summaryOfCampaign(9, "Villa Beirut opening", { byProton: true, posts: 3, drafts: 3 })]);
                return HttpResponse.json({ actionId: "s1", status: "succeeded", message: "The campaign and its 3 drafts are saved.", refs: [], uiCommands: [] });
            }));
        const user = userEvent.setup();
        expect(await screen.findByText("No campaigns yet")).toBeInTheDocument();

        await user.click(await screen.findByRole("button", { name: /^Proton, / }));
        const panel = await screen.findByRole("dialog", { name: "Proton" });
        await user.type(within(panel).getByRole("textbox", { name: "Ask Proton" }), "Plan social media posts for Villa Beirut");
        await user.click(within(panel).getByRole("button", { name: "Send" }));
        // Proton is told it is in the Social media area, on the Campaigns page
        await waitFor(() => expect(asked).toMatchObject({ page: { area: "social", page: "social_campaigns" } }));

        const group = await within(panel).findByRole("group", { name: "Plan 3 posts for Villa Beirut" });
        expect(within(group).getByText("Change for you to confirm · Social media")).toBeInTheDocument();
        expect(within(group).getByText("Proton only makes drafts: nothing is scheduled or published.")).toBeInTheDocument();
        expect(within(group).queryByRole("button", { name: "Confirm" })).toBeNull();
        await user.click(within(group).getByRole("button", { name: "Review" }));
        await waitFor(() => expect(within(group).getByRole("button", { name: "Confirm" })).toBeEnabled());
        await user.click(within(group).getByRole("button", { name: "Confirm" }));

        expect(await within(group).findByText("The campaign and its 3 drafts are saved.")).toBeInTheDocument();
        expect(sent).toEqual([{ path: "s1/confirm", body: { conversationId: "c1" } }]);
        // the page behind the panel loaded the campaigns again, with no help from the card
        const list = await screen.findByRole("list", { name: "Campaigns" });
        expect(within(list).getByText("Villa Beirut opening")).toBeInTheDocument();
        expect(within(list).getByText("Proton")).toBeInTheDocument();
    });
});
