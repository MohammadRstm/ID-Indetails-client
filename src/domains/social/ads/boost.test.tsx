import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { liveAnalytics } from "../analytics/analyticsTestKit";
import { livePost, postOf, refusedFields, servedOptions, targetOf } from "../posts/postsTestKit";
import { adDetailOf, adOf, adsOf, liveAds } from "./adsTestKit";

const boss = personas.superAdmin;
const maya = personas.socialAdmin;

/** Post 7, out on Instagram and Facebook, unless a test says otherwise. */
const out = (change = {}) => postOf(7, {
    status: "published", canEdit: false, canPublish: false, canDelete: false, canSubmit: false, canSchedule: false,
    targets: [targetOf(70, "instagram", "feed", { status: "published" }), targetOf(71, "facebook", "feed", { status: "published" })], ...change,
});

function open(ads = liveAds(), post = out()) {
    renderApp("/social/posts/7", boss, servedOptions(), ...liveAnalytics().handlers, ...ads.handlers, ...livePost(post).handlers);
    return ads;
}

/** Opens the Boost window and fills in the least it needs: a daily budget of $10 and Lebanon. */
async function boostWindow() {
    await userEvent.click(await screen.findByRole("button", { name: "Boost" }));
    return screen.findByRole("dialog", { name: /Boost this post/ });
}

async function fillLeast(dialog: HTMLElement) {
    await userEvent.type(within(dialog).getByLabelText("Daily budget"), "10");
    await userEvent.type(within(dialog).getByRole("textbox", { name: "Search countries and cities" }), "Leb");
    await userEvent.click(await within(dialog).findByRole("button", { name: "Lebanon" }));
}

describe("boosting a published post", () => {
    it("lists the post's boosts", async () => {
        const ads = open(liveAds(adsOf({ campaigns: [adOf(1)] })));
        const boosts = (await screen.findByText("Boosts", { selector: ".panel-title" })).closest(".panel") as HTMLElement;
        expect(await within(boosts).findByRole("link", { name: "Boost 1" })).toHaveAttribute("href", "/social/ads/1");
        expect(boosts).toHaveTextContent("$42.50 spent");
        expect(ads.box.asked[0]).toMatchObject({ postId: "7" });
    });

    it("sends the place, the goal, the budget, the days and the audience chosen", async () => {
        const ads = open();
        const dialog = await boostWindow();
        await userEvent.click(within(dialog).getByRole("tab", { name: "Facebook post" }));
        await userEvent.click(within(dialog).getByRole("tab", { name: "Leads" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Instant form" }));
        // an inactive form isn't offered
        expect(screen.queryByRole("option", { name: "Old form" })).toBeNull();
        await userEvent.click(await screen.findByRole("option", { name: "Villa enquiry" }));
        await userEvent.type(within(dialog).getByLabelText("Daily budget"), "10");
        const days = within(dialog).getByLabelText("Days");
        await userEvent.clear(days);
        await userEvent.type(days, "5");
        expect(dialog).toHaveTextContent("Spends up to $50.00");
        await userEvent.type(within(dialog).getByRole("textbox", { name: "Search countries and cities" }), "Bei");
        await userEvent.click(await within(dialog).findByRole("button", { name: "Beirut, LB" }));
        expect(within(dialog).getByRole("slider", { name: "Radius around Beirut" })).toHaveValue("25");
        await userEvent.type(within(dialog).getByRole("textbox", { name: "Search interests (optional)" }), "Arch");
        await userEvent.click(await within(dialog).findByRole("button", { name: "Architecture" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Boost" }));

        await waitFor(() => expect(ads.box.boosts).toHaveLength(1));
        expect(ads.box.boosts[0]).toEqual({
            targetId: 71, goal: "leads", dailyBudget: 10, totalBudget: null, days: 5,
            audience: { places: [{ key: "2391", name: "Beirut", kind: "city", radiusKm: 25 }], ageMin: 18, ageMax: 65, interests: [{ id: "6003", name: "Architecture" }], facebook: true, instagram: true },
            housing: false, chat: null, leadFormId: "900", name: null,
        });
        const result = await screen.findByRole("dialog", { name: /Boost sent/ });
        expect(result).toHaveTextContent("In review");
        expect(within(result).getByRole("link", { name: "Open the ad" })).toHaveAttribute("href", "/social/ads/9");
    });

    it("offers Leads only from the Facebook post", async () => {
        open();
        const dialog = await boostWindow();
        expect(within(dialog).getByRole("tab", { name: "Instagram post" })).toHaveAttribute("aria-selected", "true");
        expect(within(dialog).queryByRole("tab", { name: "Leads" })).toBeNull();
    });

    it("says what is missing before anything is sent", async () => {
        const ads = open();
        const dialog = await boostWindow();
        await userEvent.click(within(dialog).getByRole("button", { name: "Boost" }));
        expect(within(dialog).getByText("Enter the budget.")).toBeInTheDocument();
        expect(within(dialog).getByText("Choose at least one country or city.")).toBeInTheDocument();
        expect(ads.box.boosts).toHaveLength(0);
    });

    it("keeps housing ads to Meta's rule: every age, no interests", async () => {
        const ads = open();
        const dialog = await boostWindow();
        await fillLeast(dialog);
        await userEvent.click(within(dialog).getByRole("checkbox", { name: /housing/ }));
        expect(within(dialog).queryByRole("textbox", { name: "Search interests (optional)" })).toBeNull();
        await userEvent.click(within(dialog).getByRole("button", { name: "Boost" }));
        await waitFor(() => expect(ads.box.boosts).toHaveLength(1));
        expect(ads.box.boosts[0]).toMatchObject({ housing: true, audience: { ageMin: 18, ageMax: 65, interests: [] } });
    });

    it("shows the cap the boost would pass, in the API's words", async () => {
        const ads = liveAds();
        ads.box.refuseBoost = { status: 422, body: { type: "business", code: "social_ad_cap_exceeded", message: "This boost plans $700.00, past the cap of $200.00 a boost.", errors: null } };
        open(ads);
        const dialog = await boostWindow();
        await fillLeast(dialog);
        await userEvent.click(within(dialog).getByRole("button", { name: "Boost" }));
        expect(await within(dialog).findByText("This boost plans $700.00, past the cap of $200.00 a boost.")).toBeInTheDocument();
    });

    it("shows a field's error from the API beside it", async () => {
        const ads = liveAds();
        ads.box.refuseBoost = refusedFields({ audience: ["A housing ad's cities need a radius of at least 15 km: Meta's rule for housing."] });
        open(ads);
        const dialog = await boostWindow();
        await fillLeast(dialog);
        await userEvent.click(within(dialog).getByRole("button", { name: "Boost" }));
        expect(await within(dialog).findByText("A housing ad's cities need a radius of at least 15 km: Meta's rule for housing.")).toBeInTheDocument();
    });

    it("shows Meta's reason when a step was refused, and tries again from there", async () => {
        const ads = liveAds();
        ads.box.boosted = adDetailOf(adOf(9, { status: "failed", canPause: false, canStop: false, canRetry: true, errorMessage: "The audience is too small." }));
        ads.box.acted = adDetailOf(adOf(9, { status: "in_review" }));
        open(ads);
        const dialog = await boostWindow();
        await fillLeast(dialog);
        await userEvent.click(within(dialog).getByRole("button", { name: "Boost" }));
        const result = await screen.findByRole("dialog", { name: /didn't go through/ });
        expect(result).toHaveTextContent("The audience is too small.");
        await userEvent.click(within(result).getByRole("button", { name: "Try again" }));
        await waitFor(() => expect(ads.box.actions).toEqual(["retry"]));
        expect(await screen.findByRole("dialog", { name: /Boost sent/ })).toHaveTextContent("In review");
    });

    it("isn't offered for a story", async () => {
        const story = liveAds();
        open(story, out({ targets: [targetOf(72, "instagram", "story", { status: "published" })] }));
        await screen.findByText("Where it went");
        expect(screen.queryByText("Boosts", { selector: ".panel-title" })).toBeNull();
        expect(story.box.asked).toHaveLength(0);
    });

    it("isn't offered to social media's own staff, who don't hold it by default", async () => {
        const ads = liveAds();
        renderApp("/social/posts/7", maya, servedOptions(), ...liveAnalytics().handlers, ...ads.handlers, ...livePost(out()).handlers);
        await screen.findByText("Where it went");
        expect(screen.queryByRole("button", { name: "Boost" })).toBeNull();
        expect(ads.box.asked).toHaveLength(0);
    });
});
