import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { personas, withPermissions } from "@/test/personas";
import { P } from "@/app/permissions/codes";
import { renderApp } from "@/test/renderApp";
import type { MetricCheck, MetricChecks } from "./analytics/analyticsApi";
import type { SocialAccount, SocialConnection, SocialSettings } from "./socialApi";

const rana = personas.superAdmin;
const maya = personas.socialAdmin;

const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000).toISOString();

function account(id: number, change: Partial<SocialAccount>): SocialAccount {
    return {
        id, platform: "facebook", externalId: `ext-${id}`, name: "ID InDetails", username: null, status: "ok", statusNote: null, lastCheckedAt: minutesAgo(5),
        ...change,
    };
}

const connection = (change: Partial<SocialConnection> = {}): SocialConnection => ({
    configured: true, accounts: [], problems: [], tokenExpiresAt: null, instagramQuota: null, checkedAt: minutesAgo(5),
    ...change,
});

const page = account(1, { name: "ID InDetails", platform: "facebook" });
const instagram = account(2, { name: "ID InDetails Architects", platform: "instagram", username: "idindetails", status: "needs_attention", statusNote: "Instagram asked for the account to be confirmed." });
const old = account(3, { name: "Old Page", platform: "facebook", status: "disconnected", statusNote: "Meta no longer lists this Page." });

const connected = connection({
    // the API lists the disconnected one first: the page puts it last
    accounts: [old, page, instagram],
    problems: ["The access token ends in 6 days."],
    tokenExpiresAt: "2027-02-03T09:00:00Z",
    instagramQuota: { used: 3, total: 50 },
});

const settings = (change: Partial<SocialSettings> = {}): SocialSettings => ({
    keepOriginals: false, retentionDays: 365, minRetentionDays: 30, maxRetentionDays: 730, updatedAt: null,
    logo: null, captionSignOff: null, maxSignOffLength: 500,
    ...change,
});

const connectionHandler = (c: SocialConnection) => http.get("/api/social/connection", () => HttpResponse.json(c));
const settingsHandler = (s: SocialSettings) => http.get("/api/social/settings", () => HttpResponse.json(s));

const metric = (level: MetricCheck["level"], name: string, status: MetricCheck["status"] = "answers", note: string | null = null): MetricCheck =>
    ({ level, platform: level.startsWith("instagram") ? "instagram" : "facebook", metric: name, status, note });

const checked: MetricChecks = {
    configured: true, checkedAt: minutesAgo(5),
    metrics: [
        metric("instagram_account", "reach"), metric("instagram_account", "views"),
        metric("instagram_account", "follower_demographics", "empty"),
        metric("instagram_reel", "reels_skip_rate", "not_asked", "Nothing of this kind went out lately."),
        metric("facebook_page", "page_media_view"),
        metric("facebook_page", "page_follows_city", "refused", "(#100) The value must be a valid insights metric"),
    ],
};
const checksHandler = (c: MetricChecks) => http.get("/api/social/analytics/metric-checks", () => HttpResponse.json(c));

describe("what the platforms give, on the accounts page", () => {
    const table = () => screen.findByRole("list", { name: "What the platforms give" });
    const card = async (name: string) => within(await table()).getByRole("listitem", { name });

    it("names each figure in plain words, counts what is given, and says each reason once", async () => {
        renderApp("/social/accounts", maya, connectionHandler(connection({ accounts: [page] })), checksHandler(checked));
        const instagram = await card("Instagram account");
        expect(instagram).toHaveTextContent("2 of 3 given");
        expect(within(instagram).getByText("People reached")).toBeInTheDocument();
        expect(within(instagram).getByText("Who the followers are")).toBeInTheDocument();
        expect(instagram).toHaveTextContent("Not given: asked, but nothing has come back yet");
        // never Meta's own code names
        expect(within(instagram).queryByText("follower_demographics")).not.toBeInTheDocument();

        // nothing of the kind went out, so nothing was asked: said once, not figure by figure
        const reels = await card("Instagram reels");
        expect(reels).toHaveTextContent("Nothing of this kind went out lately.");
        expect(within(reels).queryByText("Skip rate")).not.toBeInTheDocument();

        const facebook = await card("Facebook Page");
        expect(facebook).toHaveTextContent("1 of 2 given");
        expect(facebook).toHaveTextContent("Not given: Meta doesn't offer these for this account");
        expect(facebook).toHaveTextContent("The platform's own words: (#100) The value must be a valid insights metric");
        expect(within(facebook).getByText("Followers by city")).toBeInTheDocument();

        expect(screen.getByText(/Asked 5 minutes ago/)).toBeInTheDocument();
        // asking the platforms is for those who publish
        expect(screen.queryByRole("button", { name: "Check figures" })).not.toBeInTheDocument();
    });

    it("says a reason shared by every figure once, above all of them", async () => {
        const blocked = "API access blocked. (Meta's code 200)";
        renderApp("/social/accounts", maya, connectionHandler(connection({ accounts: [page] })), checksHandler({
            configured: true, checkedAt: minutesAgo(1),
            metrics: ["reach", "views", "follower_count"].map((n) => metric("instagram_account", n, "refused", blocked)),
        }));
        const instagram = await card("Instagram account");
        expect(instagram).toHaveTextContent("None of 3 given");
        expect(within(instagram).getAllByText(/Meta hasn't given the company's app permission to read these yet/)).toHaveLength(1);
        expect(within(instagram).getAllByText(/API access blocked/)).toHaveLength(1);
        expect(within(instagram).getByText("Followers")).toBeInTheDocument();
    });

    it("takes Facebook's blocked access without a code as the same missing permission", async () => {
        renderApp("/social/accounts", maya, connectionHandler(connection({ accounts: [page] })), checksHandler({
            configured: true, checkedAt: minutesAgo(1), metrics: [metric("facebook_page", "page_views_total", "refused", "API access blocked.")],
        }));
        expect(await card("Facebook Page")).toHaveTextContent("Not given: Meta hasn't given the company's app permission to read these yet");
    });

    it("asks the platforms for a publisher, shows what they did and says so", async () => {
        let posted = 0;
        renderApp("/social/accounts", rana, connectionHandler(connection({ accounts: [page] })),
            http.post("/api/social/analytics/metric-checks/run", () => {
                posted += 1;
                return HttpResponse.json(checked);
            }));
        expect(await screen.findByText("The platforms haven't been asked yet")).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Check figures" }));
        expect(await table()).toBeInTheDocument();
        expect(posted).toBe(1);
        expect(await screen.findByText("Figures checked")).toBeInTheDocument();
    });

    it("shows why a check was refused beside the button", async () => {
        renderApp("/social/accounts", rana, connectionHandler(connection({ accounts: [page] })),
            http.post("/api/social/analytics/metric-checks/run", () =>
                HttpResponse.json({ code: "social_figures_just_read", message: "The platforms were asked a few minutes ago. Try again shortly." }, { status: 422 })));
        await userEvent.click(await screen.findByRole("button", { name: "Check figures" }));
        expect(await screen.findByText("The platforms were asked a few minutes ago. Try again shortly.")).toBeInTheDocument();
    });

    it("is left out for someone without the figures, and never asks for them", async () => {
        let asked = 0;
        renderApp("/social/accounts", withPermissions(maya, { revoke: [P.SOCIAL_ANALYTICS_VIEW] }), connectionHandler(connection({ accounts: [page] })),
            http.get("/api/social/analytics/metric-checks", () => {
                asked += 1;
                return HttpResponse.json(checked);
            }));
        expect(await screen.findByText("Connected")).toBeInTheDocument();
        expect(screen.queryByText("What the platforms give")).not.toBeInTheDocument();
        expect(asked).toBe(0);
    });
});

describe("the Social media accounts page", () => {
    it("shows each account as a card with its status, note and when it was checked, the disconnected one last", async () => {
        renderApp("/social/accounts", rana, connectionHandler(connected));
        expect(await screen.findByRole("heading", { name: "Accounts" })).toBeInTheDocument();
        const rows = within(await screen.findByRole("list", { name: "Accounts" })).getAllByRole("listitem");
        expect(rows).toHaveLength(3);
        expect(rows[0]).toHaveTextContent("ID InDetails");
        expect(rows[0]).toHaveTextContent("Facebook Page");
        expect(within(rows[0]).getByText("Connected")).toBeInTheDocument();
        expect(rows[0]).toHaveTextContent("5 minutes ago");
        expect(rows[1]).toHaveTextContent("ID InDetails Architects");
        expect(rows[1]).toHaveTextContent("Instagram · @idindetails");
        expect(within(rows[1]).getByText("Needs attention")).toBeInTheDocument();
        expect(rows[1]).toHaveTextContent("Instagram asked for the account to be confirmed.");
        expect(rows[2]).toHaveTextContent("Old Page");
        expect(within(rows[2]).getByText("Disconnected")).toBeInTheDocument();
        expect(rows[2]).toHaveTextContent("Meta no longer lists this Page.");
        expect(rows[2]).toHaveClass("social-off");
    });

    it("shows the problems, Instagram's allowance and when the access token ends", async () => {
        renderApp("/social/accounts", maya, connectionHandler(connected));
        expect(await screen.findByText("The access token ends in 6 days.")).toBeInTheDocument();
        expect(screen.getByText("3 of 50 posts used in the last 24 hours")).toBeInTheDocument();
        expect(screen.getByText(/The access token ends on .*2027/)).toBeInTheDocument();
    });

    it("leaves out the allowance and the token's end when the API gives none", async () => {
        renderApp("/social/accounts", maya, connectionHandler(connection({ accounts: [page] })));
        expect(await screen.findByText("Connected")).toBeInTheDocument();
        expect(screen.queryByText(/posts used in the last 24 hours/)).not.toBeInTheDocument();
        expect(screen.queryByText(/The access token ends/)).not.toBeInTheDocument();
    });

    it("says social media isn't connected yet when Meta isn't set up on the server", async () => {
        renderApp("/social/accounts", rana, connectionHandler(connection({ configured: false, checkedAt: null })));
        expect(await screen.findByText("Social media isn't connected yet")).toBeInTheDocument();
        expect(screen.getByText(/set on the server by the developer/)).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Check connection" })).not.toBeInTheDocument();
    });

    it("says a configured connection that was never checked hasn't been, and offers the check to a publisher only", async () => {
        const never = connectionHandler(connection({ accounts: [], checkedAt: null }));
        const { unmount } = renderApp("/social/accounts", rana, never);
        expect(await screen.findByText("The connection hasn't been checked yet")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Check connection" })).toBeInTheDocument();
        unmount();

        renderApp("/social/accounts", maya, never);
        expect(await screen.findByText("The connection hasn't been checked yet")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Check connection" })).not.toBeInTheDocument();
    });

    it("shows a failed load with a way to try again", async () => {
        renderApp("/social/accounts", rana, http.get("/api/social/connection", () => HttpResponse.json({ message: "Nothing here." }, { status: 400 })));
        expect(await screen.findByText(/Couldn't load the connection/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    });

    it("hides Check connection from someone who can't publish", async () => {
        renderApp("/social/accounts", maya, connectionHandler(connected));
        expect(await screen.findByText("ID InDetails Architects")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Check connection" })).not.toBeInTheDocument();
    });

    it("checks the connection for a publisher: asks Meta, updates the list and says so", async () => {
        let posted = 0;
        renderApp("/social/accounts", rana, connectionHandler(connection({ accounts: [page], checkedAt: minutesAgo(600) })),
            http.post("/api/social/connection/check", () => {
                posted += 1;
                return HttpResponse.json(connection({ accounts: [page, instagram], problems: ["Instagram needs the account confirmed."], instagramQuota: { used: 1, total: 50 } }));
            }));
        await screen.findByRole("button", { name: "Check connection" });
        expect(screen.queryByText("ID InDetails Architects")).not.toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Check connection" }));
        expect(await screen.findByText("ID InDetails Architects")).toBeInTheDocument();
        expect(posted).toBe(1);
        expect(screen.getByText("Instagram needs the account confirmed.")).toBeInTheDocument();
        expect(screen.getByText("1 of 50 posts used in the last 24 hours")).toBeInTheDocument();
        expect(await screen.findByText("Connection checked")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Check connection" })).toBeEnabled();
    });

    it.each([
        ["social_not_configured", "Social media isn't set up on the server yet."],
        ["social_unavailable", "Meta couldn't be reached right now. Please try again in a moment."],
    ])("shows the message of a %s answer beside the button", async (code, message) => {
        renderApp("/social/accounts", rana, connectionHandler(connection({ accounts: [page] })),
            http.post("/api/social/connection/check", () => HttpResponse.json({ code, message }, { status: 503 })));
        await userEvent.click(await screen.findByRole("button", { name: "Check connection" }));
        expect(await screen.findByText(message)).toBeInTheDocument();
        expect(screen.queryByText("Connection checked")).not.toBeInTheDocument();
        // what was on the page stays
        expect(screen.getByText("ID InDetails", { selector: ".account-name" })).toBeInTheDocument();
    });

    it("sends a Design admin without a social media permission home, and asks nothing of the social API", async () => {
        const asked: string[] = [];
        renderApp("/social/accounts", personas.designAdmin,
            http.get("/api/social/connection", () => { asked.push("connection"); return HttpResponse.json(connected); }),
            http.get("/api/social/settings", () => { asked.push("settings"); return HttpResponse.json(settings()); }));
        await waitFor(() => expect(window.location.pathname).toBe("/design/overview"));
        expect(asked).toEqual([]);
    });

    it("opens for a Design admin granted a social media permission", async () => {
        renderApp("/social/accounts", withPermissions(personas.designAdmin, { grant: [P.SOCIAL_VIEW] }), connectionHandler(connected));
        expect(await screen.findByText("ID InDetails Architects")).toBeInTheDocument();
        expect(window.location.pathname).toBe("/social/accounts");
    });
});

describe("the Social media staff page", () => {
    it("is for whoever may see people, and lists only the area's staff", async () => {
        let domain: string | null = null;
        renderApp("/social/staff", rana, http.get("/api/employees", ({ request }) => {
            domain = new URL(request.url).searchParams.get("domain");
            return HttpResponse.json({ items: [], totalCount: 0, page: 1, pageSize: 25 });
        }));
        expect(await screen.findByRole("button", { name: /Add staff/ })).toBeInTheDocument();
        await waitFor(() => expect(domain).toBe("social"));
    });
});

describe("Settings → Media storage", () => {
    const body = (request: Request) => request.json() as Promise<unknown>;

    it("shows the saved values, with the area's other sections beside it", async () => {
        renderApp("/social/settings?section=media", rana, settingsHandler(settings({ keepOriginals: true, retentionDays: 90 })));
        expect(await screen.findByRole("switch", { name: "Keep originals" })).toBeChecked();
        expect(screen.getByLabelText("Keep media for")).toHaveValue("90");
        const nav = screen.getByRole("navigation", { name: "Settings" });
        expect(within(nav).getAllByRole("button").map((b) => b.textContent)).toEqual(["Company", "Media storage", "Contact"]);
    });

    it("saves the switch with the days as they are", async () => {
        const sent: unknown[] = [];
        renderApp("/social/settings?section=media", rana, settingsHandler(settings({ retentionDays: 120 })),
            http.put("/api/social/settings", async ({ request }) => {
                const b = await body(request);
                sent.push(b);
                return HttpResponse.json(settings({ keepOriginals: true, retentionDays: 120, updatedAt: "2026-12-03T09:00:00Z" }));
            }));
        await userEvent.click(await screen.findByRole("switch", { name: "Keep originals" }));
        await waitFor(() => expect(sent).toEqual([{ keepOriginals: true, retentionDays: 120 }]));
        expect(await screen.findByText("Setting saved")).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole("switch", { name: "Keep originals" })).toBeChecked());
    });

    it("saves a new number of days with the switch as it is", async () => {
        const sent: unknown[] = [];
        renderApp("/social/settings?section=media", rana, settingsHandler(settings({ keepOriginals: true })),
            http.put("/api/social/settings", async ({ request }) => {
                const b = await body(request);
                sent.push(b);
                return HttpResponse.json(settings({ keepOriginals: true, retentionDays: 90 }));
            }));
        const days = await screen.findByLabelText("Keep media for");
        await userEvent.clear(days);
        await userEvent.type(days, "90");
        await userEvent.click(screen.getByRole("button", { name: "Save" }));
        await waitFor(() => expect(sent).toEqual([{ keepOriginals: true, retentionDays: 90 }]));
        expect(await screen.findByText("Retention saved")).toBeInTheDocument();
        // saved: nothing left to save
        await waitFor(() => expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument());
    });

    it("says beside the field, as it is typed, when the days are outside the API's range, and sends nothing", async () => {
        const sent: unknown[] = [];
        renderApp("/social/settings?section=media", rana, settingsHandler(settings()),
            http.put("/api/social/settings", async ({ request }) => { sent.push(await body(request)); return HttpResponse.json(settings()); }));
        const days = await screen.findByLabelText("Keep media for");
        await userEvent.clear(days);
        await userEvent.type(days, "10");
        expect(await screen.findByText("Media can be kept from 30 to 730 days.")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
        await userEvent.clear(days);
        await userEvent.type(days, "800");
        expect(screen.getByText("Media can be kept from 30 to 730 days.")).toBeInTheDocument();
        await userEvent.clear(days);
        expect(screen.getByText("Media can be kept from 30 to 730 days.")).toBeInTheDocument();
        await userEvent.type(days, "30");
        expect(screen.queryByText("Media can be kept from 30 to 730 days.")).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
        expect(sent).toEqual([]);
    });

    it("shows the API's own message beside the field when it refuses the days", async () => {
        renderApp("/social/settings?section=media", rana, settingsHandler(settings()),
            http.put("/api/social/settings", () => HttpResponse.json(
                { code: "validation_failed", message: "Check the highlighted fields.", errors: { retentionDays: ["The company keeps media for 100 days at most."] } }, { status: 400 })));
        const days = await screen.findByLabelText("Keep media for");
        await userEvent.clear(days);
        await userEvent.type(days, "200");
        await userEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(await screen.findByText("The company keeps media for 100 days at most.")).toBeInTheDocument();
    });

    it("is read-only without social:publish", async () => {
        renderApp("/social/settings?section=media", maya, settingsHandler(settings({ keepOriginals: true, retentionDays: 90 })));
        const keep = await screen.findByRole("switch", { name: "Keep originals" });
        expect(keep).toBeChecked();
        expect(keep).toBeDisabled();
        expect(screen.getByLabelText("Keep media for")).toBeDisabled();
        expect(screen.getByLabelText("Keep media for")).toHaveValue("90");
        expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
    });

    it("isn't a section of a business's Settings", async () => {
        renderApp("/design/settings?section=media", personas.designAdmin);
        expect(await screen.findByRole("heading", { name: "Settings" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Media storage" })).not.toBeInTheDocument();
    });
});
