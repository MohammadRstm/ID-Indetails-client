import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { P } from "@/app/permissions/codes";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { usd } from "./leadSearchApi";
import { draftEstimateOf, estimateOf, leadOf, liveLeadSearch, objectiveOf, searchOf } from "./leadSearchTestKit";

const boss = personas.superAdmin;
// given only the view permission by hand: reads everything, changes nothing (the API sends canRun, canEdit and canLookDeeper false)
const reader = withPermissions(personas.designAdmin, { grant: [P.LEAD_SEARCH_VIEW] });

function readOnly(live: ReturnType<typeof liveLeadSearch>) {
    live.box.lead = { ...live.box.lead, canLookDeeper: false };
    live.box.searches = { ...live.box.searches, canRun: false };
    live.box.profile = { ...live.box.profile, canEdit: false };
    live.box.objectives = { ...live.box.objectives, canEdit: false };
}

describe("Lead Search's Leads page", () => {
    it("lists the leads, a private person without a name, and asks for the filters chosen", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/leads", boss, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Leads" })).toBeInTheDocument();
        await waitFor(() => expect(live.box.asked[0]).toEqual({ page: "1", pageSize: "30" }));

        const rows = (await screen.findAllByRole("row")).slice(1);
        expect(rows).toHaveLength(2);
        expect(rows[0]).toHaveTextContent("Cedar School 1");
        expect(rows[0]).toHaveTextContent("school1.test");
        expect(rows[0]).toHaveTextContent("Qualified");
        expect(rows[0]).toHaveTextContent("82.5");
        expect(rows[1]).toHaveTextContent("A private person");

        await userEvent.click(screen.getByRole("button", { name: "Shortlisted" }));
        await waitFor(() => expect(live.box.asked.at(-1)).toEqual({ status: "shortlisted", page: "1", pageSize: "30" }));
        await userEvent.click(screen.getByRole("switch", { name: "Show expired and dismissed leads" }));
        await waitFor(() => expect(live.box.asked.at(-1)).toMatchObject({ status: "shortlisted", includeHidden: "true" }));
    });

    it("says how to find leads when there are none yet", async () => {
        const live = liveLeadSearch();
        live.box.leads = { items: [], page: 1, pageSize: 30, total: 0 };
        renderApp("/leads/leads", boss, ...live.handlers);
        expect(await screen.findByText(/No leads yet/)).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Searches" })).toHaveAttribute("href", "/leads/searches");
    });

    it("opens a lead from its row", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/leads", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("row", { name: /Cedar School 1/ }));
        expect(await screen.findByRole("heading", { name: "Cedar School" })).toBeInTheDocument();
        expect(window.location.pathname).toBe("/leads/leads/1");
    });

    it("isn't open to someone who may only start searches", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/leads", withPermissions(personas.designAdmin, { grant: [P.LEAD_SEARCH_RUN] }), ...live.handlers);
        expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
        expect(live.box.asked).toHaveLength(0);
    });
});

describe("a lead's page", () => {
    it("shows each field with the quotes behind it, and which ones rest on the check's word", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/leads/1", boss, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Cedar School" })).toBeInTheDocument();
        expect(screen.getByText("“Cedar School invites architects”")).toBeInTheDocument();
        expect(screen.getByText("“full architectural design of the new campus”")).toBeInTheDocument();
        expect(screen.getAllByText("On the page")).toHaveLength(2);
        expect(screen.getByText(/Not found in the page's text: it rests on the check's word$/)).toBeInTheDocument();
        // a quote from another page links to that page
        expect(screen.getByRole("link", { name: /school1\.test/ })).toHaveAttribute("href", "https://school1.test/terms.pdf");
        expect(screen.getByRole("link", { name: /Open the page/ })).toHaveAttribute("href", "https://school1.test/tender");
        expect(screen.getByRole("link", { name: /Open the page/ })).toHaveAttribute("rel", "noopener noreferrer");
        // the objective that found it twice is named once
        expect(screen.getByText("EN-02 (Exa search)")).toBeInTheDocument();
    });

    it("never makes a link of an address that isn't a web page", async () => {
        const live = liveLeadSearch();
        live.box.lead = leadOf(1, { url: "javascript:alert(1)", evidence: [] });
        renderApp("/leads/leads/1", boss, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Cedar School" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: /Open the page/ })).not.toBeInTheDocument();
        expect(screen.getByText("No quote backs this lead.")).toBeInTheDocument();
    });

    it("shortlists the lead, then offers to put it back, and saves a note", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/leads/1", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Shortlist" }));
        await waitFor(() => expect(live.box.patches).toEqual([{ status: "shortlisted" }]));
        expect(await screen.findByRole("button", { name: "Put back as new" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Shortlist" })).not.toBeInTheDocument();
        expect(await screen.findByText(/Shortlisted by Rana Haddad/)).toBeInTheDocument();

        const save = screen.getByRole("button", { name: "Save note" });
        expect(save).toBeDisabled();
        await userEvent.type(screen.getByRole("textbox", { name: "Note" }), "  Call the school's office  ");
        await userEvent.click(save);
        await waitFor(() => expect(live.box.patches.at(-1)).toEqual({ note: "Call the school's office" }));
    });

    it("starts a deeper look after saying what it costs, follows it, and cancels it", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/leads/1", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Look deeper" }));
        const dialog = await screen.findByRole("dialog", { name: "Look deeper at this lead" });
        expect(within(dialog).getByText(usd(0.6))).toBeInTheDocument();
        expect(live.box.deeperLooks).toEqual([]);
        await userEvent.click(within(dialog).getByRole("button", { name: `Start, about ${usd(0.6)}` }));
        await waitFor(() => expect(live.box.deeperLooks).toEqual([1]));

        expect(await screen.findByText(/The deeper look is running/)).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Look deeper" })).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Cancel it" }));
        await waitFor(() => expect(live.box.cancelled).toEqual([9]));
    });

    it("says why a deeper look isn't offered on a lead that matches a client", async () => {
        const live = liveLeadSearch();
        live.box.lead = leadOf(1, { client: { match: "existing", clientId: null, name: null }, canLookDeeper: false });
        renderApp("/leads/leads/1", boss, ...live.handlers);
        expect(await screen.findByText("A deeper look isn't offered on a lead that matches a client.")).toBeInTheDocument();
        expect(screen.getByText("An existing client")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Look deeper/ })).not.toBeInTheDocument();
    });

    it("lets someone who may only look read the lead and its note, and change nothing", async () => {
        const live = liveLeadSearch();
        readOnly(live);
        live.box.lead = { ...live.box.lead, note: "Their tender closes soon" };
        renderApp("/leads/leads/1", reader, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Cedar School" })).toBeInTheDocument();
        expect(screen.getByText("Their tender closes soon")).toBeInTheDocument();
        expect(screen.queryByRole("textbox", { name: "Note" })).not.toBeInTheDocument();
        for (const name of ["Shortlist", "Dismiss", "Look deeper"]) expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    });

    it("says a lead that isn't there isn't found", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/leads/abc", boss, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Lead not found" })).toBeInTheDocument();
    });
});

describe("Lead Search's Searches page", () => {
    it("shows the month's spending and each search's counts, and one search's cost by provider", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/searches", boss, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Searches" })).toBeInTheDocument();
        expect(await screen.findByText(usd(57.5))).toBeInTheDocument();
        const row = await screen.findByRole("row", { name: /Rana Haddad/ });
        expect(row).toHaveTextContent("Completed");
        expect(row).toHaveTextContent("310");
        expect(row).toHaveTextContent(usd(5.92));

        await userEvent.click(row);
        const dialog = await screen.findByRole("dialog", { name: "Search" });
        expect(await within(dialog).findByText(`${usd(5.92)}: ${usd(0.62)} with Exa, ${usd(5.3)} with Anthropic`)).toBeInTheDocument();
    });

    it("starts a search after showing its estimate", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/searches", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Start a search" }));
        const dialog = await screen.findByRole("dialog", { name: "Start a search" });
        expect(await within(dialog).findByText("120 Exa searches, for 40 active objectives")).toBeInTheDocument();
        expect(live.box.started).toBe(0);
        await userEvent.click(within(dialog).getByRole("button", { name: `Start, about ${usd(6.4)}` }));
        await waitFor(() => expect(live.box.started).toBe(1));
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Start a search" })).not.toBeInTheDocument());
    });

    it("says why a search can't start, and doesn't let it", async () => {
        const live = liveLeadSearch();
        live.box.estimate = estimateOf({ canStart: false, blocker: "lead_search_busy" });
        renderApp("/leads/searches", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Start a search" }));
        const dialog = await screen.findByRole("dialog", { name: "Start a search" });
        expect(await within(dialog).findByText("A search, deeper look or drafting is already running. One runs at a time.")).toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: /^Start, about/ })).toBeDisabled();
    });

    it("follows a running search and cancels it", async () => {
        const live = liveLeadSearch();
        live.box.searches = { ...live.box.searches, items: [searchOf(5, { status: "running", finishedAt: null, qualified: 1 }), searchOf(3)] };
        renderApp("/leads/searches", boss, ...live.handlers);
        expect(await screen.findByText("A search is running")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Cancel it" }));
        await waitFor(() => expect(live.box.cancelled).toEqual([5]));
    });

    it("shows a drafting run with what it drafted for and how many drafts it added", async () => {
        const live = liveLeadSearch();
        live.box.searches = {
            ...live.box.searches,
            items: [searchOf(8, { kind: "objective_draft", market: "AE", language: "en", objectives: 3, results: 4, kept: 2, checked: 0, qualified: 0, spentUsd: 0.11 })],
        };
        renderApp("/leads/searches", boss, ...live.handlers);
        const row = await screen.findByRole("row", { name: /Objective drafts/ });
        expect(row).toHaveTextContent("Objective drafts · AE, English");
        expect(row).toHaveTextContent("2 of 4 drafts added, at most 3");
        expect(row).toHaveTextContent(usd(0.11));
    });

    it("lets someone who may only look see the searches without starting one", async () => {
        const live = liveLeadSearch();
        readOnly(live);
        renderApp("/leads/searches", reader, ...live.handlers);
        expect(await screen.findByRole("row", { name: /Rana Haddad/ })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Start a search" })).not.toBeInTheDocument();
    });
});

describe("Lead Search's Setup page", () => {
    it("shows the profile, and the objectives by whether they run or wait for review", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/setup", boss, ...live.handlers);
        expect(await screen.findByRole("heading", { name: "Setup" })).toBeInTheDocument();
        expect(await screen.findByText("Architecture and interior design for homes, schools and offices.")).toBeInTheDocument();
        const markets = within(screen.getByRole("region", { name: "Markets" })).getAllByRole("listitem");
        expect(markets).toHaveLength(2);
        expect(within(markets[0]).getByText("Lebanon")).toBeInTheDocument();
        expect(within(markets[0]).getAllByText(/^(Arabic|English)$/).map((tag) => tag.textContent)).toEqual(["Arabic", "English"]);
        const services = within(screen.getByRole("region", { name: "Services" })).getAllByRole("listitem");
        expect(services.map((tag) => tag.textContent)).toEqual(["Architecture", "Interior design"]);
        expect(within(screen.getByRole("region", { name: "Left out" })).getByRole("listitem")).toHaveTextContent("Jobs for staff");

        const codes = () => screen.getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0].textContent);
        await waitFor(() => expect(codes()).toEqual(["EN-01", "AR-01"]));
        await userEvent.click(screen.getByRole("button", { name: /^Needs review/ }));
        expect(codes()).toEqual(["AR-01"]);
        await userEvent.click(screen.getByRole("button", { name: /^Switched off/ }));
        expect(codes()).toEqual(["EN-03"]);
    });

    it("saves the profile whole, one list item per line", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/setup", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
        const dialog = await screen.findByRole("dialog", { name: "Company profile" });
        const services = within(dialog).getByRole("textbox", { name: "Services" });
        await userEvent.type(services, "\n\nLandscape  ");
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(live.box.savedProfiles).toHaveLength(1));
        expect(live.box.savedProfiles[0]).toMatchObject({
            services: ["Architecture", "Interior design", "Landscape"],
            markets: [{ code: "LB", name: "Lebanon", languages: ["ar", "en"] }, { code: "AE", name: "United Arab Emirates", languages: ["en"] }],
            pagesToCheck: 30,
        });
    });

    it("says what the profile is missing and doesn't send it", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/setup", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
        const dialog = await screen.findByRole("dialog", { name: "Company profile" });
        await userEvent.clear(within(dialog).getByRole("textbox", { name: /What the company does/ }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Remove market 2" }));
        await userEvent.clear(within(dialog).getByRole("textbox", { name: "Market 1 code" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        expect(await within(dialog).findByText("Say what the company does.")).toBeInTheDocument();
        expect(within(dialog).getByText("A market is a two-letter country code, such as LB.")).toBeInTheDocument();
        expect(live.box.savedProfiles).toHaveLength(0);
    });

    it("marks an objective high value", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/setup", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("row", { name: /EN-01/ }));
        const dialog = await screen.findByRole("dialog", { name: "Objective EN-01" });
        await userEvent.click(within(dialog).getByRole("switch", { name: "High value" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(live.box.savedObjectives).toHaveLength(1));
        expect(live.box.savedObjectives[0]).toMatchObject({ id: 1, body: { code: "EN-01", market: "LB", language: "en", highValue: true, active: true, queries: ["school tender architect Lebanon"] } });
    });

    it("adds an objective in one of the profile's markets", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/setup", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Add an objective" }));
        const dialog = await screen.findByRole("dialog", { name: "Add an objective" });
        await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
        expect(await within(dialog).findByText("Give at least one query.")).toBeInTheDocument();
        expect(live.box.savedObjectives).toHaveLength(0);

        await userEvent.type(within(dialog).getByRole("textbox", { name: /Code/ }), "en-09");
        await userEvent.type(within(dialog).getByRole("textbox", { name: /Category/ }), "Clinics");
        await userEvent.type(within(dialog).getByRole("textbox", { name: /Brief/ }), "Clinics planning a new building.");
        await userEvent.type(within(dialog).getByRole("textbox", { name: /Queries/ }), "clinic expansion architect{enter}new clinic building");
        await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
        await waitFor(() => expect(live.box.savedObjectives).toHaveLength(1));
        expect(live.box.savedObjectives[0]).toMatchObject({
            id: null,
            body: { code: "EN-09", market: "LB", language: "ar", category: "Clinics", window: "signal", queries: ["clinic expansion architect", "new clinic building"], active: true, highValue: false },
        });
    });

    it("drafts objectives where they are thin, after saying what drafting costs", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/setup", boss, ...live.handlers);
        expect(await screen.findByLabelText("Thin markets and languages"))
            .toHaveTextContent("Thin: United Arab Emirates, English (none active) · Lebanon, Arabic (1 active).");
        await userEvent.click(screen.getByRole("button", { name: "Draft for them" }));
        const dialog = await screen.findByRole("dialog", { name: "Suggest objectives" });
        const thin = within(within(dialog).getByRole("list", { name: "Thin markets and languages" })).getAllByRole("listitem");
        expect(thin.map((li) => li.textContent)).toEqual(["United Arab Emirates, English · none active", "Lebanon, Arabic · 1 active"]);
        expect(await within(dialog).findByText(usd(0.13))).toBeInTheDocument();
        expect(live.box.drafts).toEqual([]);
        await userEvent.click(within(dialog).getByRole("button", { name: `Draft, about ${usd(0.13)}` }));
        await waitFor(() => expect(live.box.drafts).toEqual([{}]));
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Suggest objectives" })).not.toBeInTheDocument());
    });

    it("drafts for one market and language, up to the number chosen", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/setup", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Suggest objectives" }));
        const dialog = await screen.findByRole("dialog", { name: "Suggest objectives" });
        await userEvent.click(within(dialog).getByRole("tab", { name: "One market and language" }));
        await userEvent.click(within(dialog).getByLabelText("Market and language"));
        await userEvent.click(screen.getByRole("option", { name: "Lebanon, English · 2 active" }));
        await userEvent.click(within(dialog).getByLabelText("Drafts, at most"));
        await userEvent.click(screen.getByRole("option", { name: "5" }));
        await userEvent.click(await within(dialog).findByRole("button", { name: `Draft, about ${usd(0.13)}` }));
        await waitFor(() => expect(live.box.drafts).toEqual([{ market: "LB", language: "en", count: 5 }]));
    });

    it("says why drafting can't start, and doesn't let it", async () => {
        const live = liveLeadSearch();
        live.box.draftEstimate = draftEstimateOf({ canStart: false, blocker: "lead_search_over_cap" });
        renderApp("/leads/setup", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Suggest objectives" }));
        const dialog = await screen.findByRole("dialog", { name: "Suggest objectives" });
        expect(await within(dialog).findByText("What it could cost is more than is left of the month's cap.")).toBeInTheDocument();
        expect(within(dialog).getByRole("button", { name: /^Draft, about/ })).toBeDisabled();
    });

    it("shows Claude drafting and cancels it", async () => {
        const live = liveLeadSearch();
        live.box.searches = {
            ...live.box.searches,
            items: [searchOf(7, { kind: "objective_draft", status: "running", market: "AE", language: "en", finishedAt: null, results: 0, kept: 0 })],
        };
        renderApp("/leads/setup", boss, ...live.handlers);
        expect(await screen.findByRole("status", { name: "Drafting objectives" }))
            .toHaveTextContent("Claude is drafting objectives for United Arab Emirates, English.");
        expect(screen.getByRole("button", { name: "Suggest objectives" })).toBeDisabled();
        await userEvent.click(screen.getByRole("button", { name: "Cancel it" }));
        await waitFor(() => expect(live.box.cancelled).toEqual([7]));
    });

    it("lists the drafts, and discards one only after asking", async () => {
        const live = liveLeadSearch();
        live.box.objectives = {
            ...live.box.objectives,
            items: [...live.box.objectives.items, objectiveOf(4, { code: "EN-21", market: "AE", active: false, needsReview: true, draftedAt: "2026-12-10T09:00:00Z" })],
        };
        renderApp("/leads/setup", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: /^Drafts/ }));
        const row = await screen.findByRole("row", { name: /EN-21/ });
        expect(within(row).getByText("Draft")).toBeInTheDocument();
        expect(within(row).queryByText("Off")).not.toBeInTheDocument();

        await userEvent.click(row);
        const dialog = await screen.findByRole("dialog", { name: "Objective EN-21" });
        expect(within(dialog).getByText("A draft by Claude")).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("button", { name: "Discard draft" }));
        const ask = within(dialog).getByRole("group", { name: "Discard this draft?" });
        await userEvent.click(within(ask).getByRole("button", { name: "Keep it" }));
        expect(live.box.discarded).toEqual([]);
        await userEvent.click(within(dialog).getByRole("button", { name: "Discard draft" }));
        await userEvent.click(within(within(dialog).getByRole("group", { name: "Discard this draft?" })).getByRole("button", { name: "Discard" }));
        await waitFor(() => expect(live.box.discarded).toEqual([4]));
        await waitFor(() => expect(screen.queryByRole("row", { name: /EN-21/ })).not.toBeInTheDocument());
    });

    it("offers no discard for an objective that isn't a draft", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/setup", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("row", { name: /EN-01/ }));
        const dialog = await screen.findByRole("dialog", { name: "Objective EN-01" });
        expect(within(dialog).queryByRole("button", { name: "Discard draft" })).not.toBeInTheDocument();
    });

    it("offers to draft for a language the profile gains, and drafts only when asked", async () => {
        const live = liveLeadSearch();
        renderApp("/leads/setup", boss, ...live.handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
        const profile = await screen.findByRole("dialog", { name: "Company profile" });
        await userEvent.click(within(profile).getByRole("checkbox", { name: "Market 2 in Arabic" }));
        await userEvent.click(within(profile).getByRole("button", { name: "Save" }));
        await waitFor(() => expect(live.box.savedProfiles).toHaveLength(1));

        const offer = await screen.findByRole("status", { name: "New in the profile" });
        expect(offer).toHaveTextContent("The profile now has United Arab Emirates, Arabic.");
        expect(live.box.drafts).toEqual([]);
        await userEvent.click(within(offer).getByRole("button", { name: "Draft for it" }));
        const dialog = await screen.findByRole("dialog", { name: "Suggest objectives" });
        await waitFor(() => expect(within(dialog).getByLabelText("Market and language")).toHaveTextContent("United Arab Emirates, Arabic · none active"));
        await userEvent.click(await within(dialog).findByRole("button", { name: `Draft, about ${usd(0.13)}` }));
        await waitFor(() => expect(live.box.drafts).toEqual([{ market: "AE", language: "ar", count: 3 }]));
    });

    it("shows someone who may only look the objective without changing it", async () => {
        const live = liveLeadSearch();
        readOnly(live);
        renderApp("/leads/setup", reader, ...live.handlers);
        expect(await screen.findByText("Architecture and interior design for homes, schools and offices.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Add an objective" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Suggest objectives" })).not.toBeInTheDocument();
        // the thin markets and languages are shown, without the offer to draft for them
        expect(await screen.findByLabelText("Thin markets and languages")).toHaveTextContent("United Arab Emirates, English (none active)");
        expect(screen.queryByRole("button", { name: "Draft for them" })).not.toBeInTheDocument();
        await userEvent.click(await screen.findByRole("row", { name: /EN-01/ }));
        const dialog = await screen.findByRole("dialog", { name: "Objective EN-01" });
        expect(within(dialog).getByText("school tender architect Lebanon")).toBeInTheDocument();
        expect(within(dialog).queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    });
});
