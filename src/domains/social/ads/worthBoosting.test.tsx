import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { personas } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { liveAds, suggestionOf, suggestionsOf } from "./adsTestKit";

const boss = personas.superAdmin;

const panel = async () => (await screen.findByText("Proton suggests to boost", { selector: ".panel-title" })).closest(".panel") as HTMLElement;

describe("Proton suggests to boost, on the Ads page", () => {
    it("shows the mark from its types, without a line per type", async () => {
        renderApp("/social/ads", boss, ...liveAds().handlers);
        const worth = await panel();
        expect(await within(worth).findByText(/Your mark:/)).toBeInTheDocument();
        expect(worth).toHaveTextContent("Your mark: Villa 48%, Apartment building 22%");
        // a type outside the mark isn't named in it
        expect(worth).not.toHaveTextContent("Interior");
        expect(within(worth).queryByRole("list", { name: "The mark's types" })).not.toBeInTheDocument();
    });

    it("lists each post with its score, project, type and suggested countries, its reasons behind Why", async () => {
        const ads = liveAds();
        ads.box.suggestions = suggestionsOf({ posts: [suggestionOf(12), suggestionOf(13, { score: 61, projectTitle: null, typeName: null, countries: [], reasons: ["Fresh"] })] });
        renderApp("/social/ads", boss, ...ads.handlers);
        const worth = await panel();
        const cards = await within(worth).findAllByRole("listitem", { name: /Suggested post scoring/ });
        expect(cards).toHaveLength(2);
        const first = cards[0];
        expect(first).toHaveTextContent("82/100");
        expect(first).toHaveTextContent("Villa Mounir · Villa");
        expect(within(first).getByLabelText("Suggested countries")).toHaveTextContent("LebanonUnited Arab Emirates");
        expect(first).toHaveTextContent("Suggested countriesLebanonUnited Arab Emirates");
        // the reasons stay hidden until Why is pressed
        expect(within(first).queryByRole("list", { name: "Why" })).toBeNull();
        const why = within(first).getByRole("button", { name: "Why" });
        expect(why).toHaveAttribute("aria-expanded", "false");
        await userEvent.click(why);
        expect(why).toHaveAttribute("aria-expanded", "true");
        expect(within(first).getByRole("list", { name: "Why" })).toHaveTextContent("Villa is 48% of the company's work");
        expect(within(first).getByRole("link", { name: "Open the post" })).toHaveAttribute("href", "/social/posts/12");
        expect(cards[1]).toHaveTextContent("61/100");
        expect(within(cards[1]).queryByLabelText("Suggested countries")).toBeNull();
    });

    it("says what the mark couldn't count", async () => {
        renderApp("/social/ads", boss, ...liveAds().handlers);
        const worth = await panel();
        // a "!" at the end of the mark line: its name says what's missing, and it opens the projects to fix it
        const missing = await within(worth).findByRole("link", { name: /12 of 30 projects have no type, 4 have no area/ });
        expect(missing).toHaveAttribute("href", "/design/projects");
        expect(screen.queryByRole("tooltip")).toBeNull();
        await userEvent.hover(missing);
        expect(screen.getByRole("tooltip")).toHaveTextContent("12 of 30 projects have no type, 4 have no area");
    });

    it("says so when there is no post to suggest, and when there is no mark yet", async () => {
        const ads = liveAds();
        ads.box.suggestions = suggestionsOf({ posts: [], mark: [], projects: 0, projectsWithoutType: 0, projectsWithoutArea: 0 });
        renderApp("/social/ads", boss, ...ads.handlers);
        const worth = await panel();
        expect(await within(worth).findByText(/No post to suggest right now/)).toBeInTheDocument();
        expect(within(worth).getByText(/No mark yet/)).toBeInTheDocument();
    });

    it("opens the Boost window for the post's place with its countries filled in, and boosts nothing by itself", async () => {
        const ads = liveAds();
        renderApp("/social/ads", boss, ...ads.handlers);
        const worth = await panel();
        await userEvent.click(await within(worth).findByRole("button", { name: "Boost" }));
        const dialog = await screen.findByRole("dialog", { name: /Boost this post/ });
        const places = within(dialog).getByRole("list", { name: "Places" });
        expect(places).toHaveTextContent("Lebanon country");
        expect(places).toHaveTextContent("United Arab Emirates country");
        expect(ads.box.boosts).toEqual([]);

        await userEvent.type(within(dialog).getByLabelText("Daily budget"), "10");
        await userEvent.click(within(dialog).getByRole("button", { name: "Boost" }));
        await waitFor(() => expect(ads.box.boosts).toHaveLength(1));
        expect(ads.box.boosts[0]).toMatchObject({
            targetId: 120,
            audience: expect.objectContaining({
                places: [{ key: "LB", name: "Lebanon", kind: "country", radiusKm: null }, { key: "AE", name: "United Arab Emirates", kind: "country", radiusKm: null }],
                instagram: true,
            }),
        });
    });
});
