import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { P } from "@/app/permissions/codes";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import type { ConnectAnswer, ConnectorChange, ConnectorConnection } from "./connectorApi";

const { superAdmin, designAdmin } = personas;
const ASKED = {
    client_id: "hourline-claude", redirect_uri: "https://claude.ai/api/mcp/auth_callback", response_type: "code",
    code_challenge: "abc", code_challenge_method: "S256", resource: "https://connect.example.com/mcp", state: "s-1",
};
const connectPath = `/connect?${new URLSearchParams(ASKED)}`;
const claude = http.get("/api/connector/app", ({ request }) => new URL(request.url).searchParams.get("clientId") === ASKED.client_id
    ? HttpResponse.json({ name: "Claude" })
    : HttpResponse.json({ type: "not_found", code: "not_found", message: "This app isn't set up." }, { status: 404 }));

/** The API's answer to a yes or no, sending the browser to a part of this same page (the tests have nowhere else to go). */
function answers() {
    const sent: ConnectAnswer[] = [];
    const handler = http.post("/api/connector/answer", async ({ request }) => {
        sent.push((await request.json()) as ConnectAnswer);
        return HttpResponse.json({ redirectTo: `${window.location.href}#back-to-the-app` });
    });
    return { sent, handler };
}

describe("letting an app connect", () => {
    it("names the app and who is signed in, and hands back everything the app sent with the yes", async () => {
        const { sent, handler } = answers();
        renderApp(connectPath, superAdmin, claude, handler);
        expect(await screen.findByRole("heading", { name: "Let Claude use ID InDetails as you?" })).toBeInTheDocument();
        expect(screen.getByText(`(${superAdmin.email})`, { exact: false })).toBeInTheDocument();
        await userEvent.click(screen.getByRole("button", { name: "Allow" }));
        await waitFor(() => expect(window.location.hash).toBe("#back-to-the-app"));
        expect(sent).toEqual([{
            allow: true, clientId: ASKED.client_id, redirectUri: ASKED.redirect_uri, responseType: "code",
            codeChallenge: "abc", codeChallengeMethod: "S256", resource: ASKED.resource, state: "s-1",
        }]);
        // the browser is leaving: neither button can be pressed again
        expect(screen.getByRole("button", { name: "Connecting…" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Don't allow" })).toBeDisabled();
    });

    it("tells the app no", async () => {
        const { sent, handler } = answers();
        renderApp(connectPath, superAdmin, claude, handler);
        await userEvent.click(await screen.findByRole("button", { name: "Don't allow" }));
        await waitFor(() => expect(sent).toHaveLength(1));
        expect(sent[0].allow).toBe(false);
    });

    it("says why when the answer can't be sent, and lets the person try again", async () => {
        renderApp(connectPath, superAdmin, claude, http.post("/api/connector/answer", () =>
            HttpResponse.json({ type: "validation", code: "validation_failed", message: "The app's address is missing." }, { status: 400 })));
        await userEvent.click(await screen.findByRole("button", { name: "Allow" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("The app's address is missing.");
        expect(screen.getByRole("button", { name: "Allow" })).toBeEnabled();
    });

    it("asks for the sign-in first, then comes back to the question with everything the app sent", async () => {
        renderApp(connectPath, null, claude, http.post("/api/auth/login", () =>
            HttpResponse.json({ accessToken: "t", accessTokenExpiresAt: "2030-01-01T00:00:00Z", user: superAdmin })),
        http.get("/api/auth/me", () => HttpResponse.json(superAdmin)));
        await userEvent.type(await screen.findByLabelText(/email/i), "rana@example.com");
        await userEvent.type(screen.getByLabelText(/^password/i), "a long enough password");
        await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
        expect(await screen.findByRole("heading", { name: /Let Claude use/ })).toBeInTheDocument();
        expect(window.location.search).toBe(connectPath.slice("/connect".length));
    });

    it("stops an app it doesn't know, and a person who may not connect one", async () => {
        const unknown = renderApp("/connect?problem=unknown_app", superAdmin, claude);
        expect(await screen.findByRole("heading", { name: "This app can't be connected" })).toBeInTheDocument();
        unknown.unmount();
        const other = renderApp("/connect?client_id=someone-else", superAdmin, claude);
        expect(await screen.findByRole("heading", { name: "This app can't be connected" })).toBeInTheDocument();
        other.unmount();
        renderApp(connectPath, designAdmin, claude);
        expect(await screen.findByRole("heading", { name: "You can't connect an app to ID InDetails" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Allow" })).not.toBeInTheDocument();
    });
});

const change: ConnectorChange = {
    id: "0d3c", app: "Claude", title: "Record a payment of USD 1,250.50", status: "pending", irreversible: false, message: null,
    link: "https://app.example.com/connect/change/0d3c", note: "It can be voided later.", reach: "The client is told.", check: "USD 1,250.50",
    changes: [{ label: "Received", before: "USD 0", after: "USD 1,250.50" }, { label: "Method", before: null, after: "Bank transfer" }],
};
const changeApi = (now: ConnectorChange) => http.get("/api/connector/changes/0d3c", () => HttpResponse.json(now));

describe("a change asked for in Claude or ChatGPT", () => {
    it("shows the card, carries it out on Confirm, and links to the result", async () => {
        renderApp("/connect/change/0d3c", superAdmin, changeApi(change), http.post("/api/connector/changes/0d3c/confirm", () =>
            HttpResponse.json({ ...change, status: "succeeded", message: "Payment recorded.", link: "https://app.example.com/open?type=open_project&id=2&domain=design" })));
        const card = await screen.findByRole("group", { name: change.title });
        expect(card).toHaveTextContent("Asked for in Claude");
        expect(card).toHaveTextContent("USD 0 → USD 1,250.50");
        expect(card).toHaveTextContent("The client is told.");
        expect(card).toHaveTextContent("Check this is right before you confirm: USD 1,250.50");
        await userEvent.click(within(card).getByRole("button", { name: "Confirm" }));
        expect(await screen.findByText("Payment recorded.")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", "https://app.example.com/open?type=open_project&id=2&domain=design");
        expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    });

    it("drops it on Cancel", async () => {
        renderApp("/connect/change/0d3c", superAdmin, changeApi(change), http.post("/api/connector/changes/0d3c/cancel", () =>
            HttpResponse.json({ ...change, status: "cancelled", message: "Cancelled. Nothing was changed.", link: null })));
        await userEvent.click(await screen.findByRole("button", { name: "Cancel" }));
        expect(await screen.findByText("Cancelled. Nothing was changed.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    });

    it("keeps its buttons when it can't be done just now, and has none once it is over", async () => {
        const waiting = renderApp("/connect/change/0d3c", superAdmin, changeApi(change), http.post("/api/connector/changes/0d3c/confirm", () =>
            HttpResponse.json({ ...change, message: "That's a lot of changes this hour. Try again later." })));
        await userEvent.click(await screen.findByRole("button", { name: "Confirm" }));
        expect(await screen.findByText(/a lot of changes this hour/)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Confirm" })).toBeEnabled();
        waiting.unmount();
        renderApp("/connect/change/0d3c", superAdmin, changeApi({ ...change, status: "expired", message: "This expired before it was confirmed. Nothing was changed.", link: null }));
        expect(await screen.findByText(/This expired/)).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    });

    it("isn't there for anyone else", async () => {
        const gone = renderApp("/connect/change/0d3c", superAdmin, http.get("/api/connector/changes/0d3c", () =>
            HttpResponse.json({ type: "not_found", code: "proton_action_not_found", message: "Change not found." }, { status: 404 })));
        expect(await screen.findByText("This change couldn't be found")).toBeInTheDocument();
        gone.unmount();
        renderApp("/connect/change/0d3c", designAdmin);
        expect(await screen.findByText("You don't have access to this page")).toBeInTheDocument();
    });
});

describe("a link", () => {
    it("lands on the page it is for, and Back doesn't return to the link", async () => {
        const before = window.history.length;
        renderApp("/open?type=open_page&page=company_profile", superAdmin);
        await waitFor(() => expect(window.location.pathname).toBe("/company/profile"));
        expect(window.history.length).toBe(before);
    });

    it("says so when it leads nowhere the person can go", async () => {
        renderApp("/open?type=open_page&page=salaries", designAdmin);
        expect(await screen.findByText("This page couldn't be found")).toBeInTheDocument();
    });
});

describe("connected apps", () => {
    const connection: ConnectorConnection = { id: "c-1", app: "claude", name: "Claude", connectedAt: "2026-12-30T08:00:00Z", lastUsedAt: "2026-12-30T09:00:00Z" };

    it("lists them on the person's profile and disconnects one", async () => {
        let list = [connection, { ...connection, id: "c-2", app: "chat_gpt" as const, name: "ChatGPT" }];
        renderApp("/company/profile", superAdmin,
            http.get("/api/connector/connections", () => HttpResponse.json(list)),
            http.delete("/api/connector/connections/:id", ({ params }) => {
                list = list.filter((c) => c.id !== params.id);
                return new HttpResponse(null, { status: 204 });
            }));
        await userEvent.click(await screen.findByRole("button", { name: "Disconnect Claude" }));
        await waitFor(() => expect(screen.queryByRole("button", { name: "Disconnect Claude" })).not.toBeInTheDocument());
        expect(screen.getByRole("button", { name: "Disconnect ChatGPT" })).toBeInTheDocument();
        expect(screen.getByText("Claude is disconnected")).toBeInTheDocument();
    });

    it("still shows them to someone who has lost the permission, and nothing to someone with none", async () => {
        const revoked = renderApp("/company/profile", withPermissions(superAdmin, { revoke: [P.CONNECTOR_USE] }), http.get("/api/connector/connections", () => HttpResponse.json([connection])));
        expect(await screen.findByText("Connected apps")).toBeInTheDocument();
        revoked.unmount();
        renderApp("/company/profile", superAdmin);
        expect(await screen.findByText("Access")).toBeInTheDocument();
        expect(screen.queryByText("Connected apps")).not.toBeInTheDocument();
    });
});
