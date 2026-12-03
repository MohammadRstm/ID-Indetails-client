import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { P } from "@/app/permissions/codes";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { campaignOf, campaignsOf, liveCampaigns } from "../campaigns/campaignsTestKit";

const maya = personas.socialAdmin;
// someone given only the right to look
const viewer = withPermissions(personas.designAdmin, { grant: [P.SOCIAL_VIEW] });

type Sent = { path: string; body: Record<string, unknown> };

/** The letter's two endpoints: each body is kept, and `box.refuse` makes the next call refuse. */
function letterApi() {
    const box = { calls: [] as Sent[], refuse: null as { status: number; body: object } | null };
    const answer = (path: string, make: () => Response) => async ({ request }: { request: Request }) => {
        box.calls.push({ path, body: (await request.json()) as Record<string, unknown> });
        return box.refuse ? HttpResponse.json(box.refuse.body, { status: box.refuse.status }) : make();
    };
    const handlers = [
        http.post("/api/social/permission-letter/pdf", answer("pdf", () => new HttpResponse("%PDF", {
            headers: { "content-type": "application/pdf", "content-disposition": 'attachment; filename="permission-to-share-villa-rizk.pdf"' },
        }))),
        http.post("/api/social/permission-letter/send", answer("send", () => new HttpResponse(null, { status: 204 }))),
    ];
    return { box, handlers };
}

const saved: string[] = [];
beforeEach(() => {
    saved.length = 0;
    URL.createObjectURL = vi.fn(() => "blob:letter");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved.push(this.download); });
});
afterEach(() => vi.restoreAllMocks());

async function openFromPlan(api = letterApi()) {
    renderApp("/social/campaigns", maya, ...liveCampaigns(campaignsOf([])).handlers, ...api.handlers);
    await userEvent.click(await screen.findByRole("button", { name: "Permission letter" }));
    return { api, dialog: await screen.findByRole("dialog", { name: "Permission letter" }) };
}

async function fill(dialog: HTMLElement) {
    await userEvent.type(within(dialog).getByLabelText("To"), "The Rizk family");
    await userEvent.type(within(dialog).getByLabelText("Project"), "Villa Rizk");
    await userEvent.type(within(dialog).getByLabelText("What we would share"), "photographs of the finished house");
}

describe("the permission letter", () => {
    it("says what it is, and keeps both buttons off until the letter can be made", async () => {
        const { dialog } = await openFromPlan();
        expect(within(dialog).getByText(/Nothing waits for their answer/)).toBeInTheDocument();
        const download = within(dialog).getByRole("button", { name: "Download PDF" });
        const email = within(dialog).getByRole("button", { name: "Email it" });
        expect(download).toBeDisabled();
        expect(email).toBeDisabled();
        // both places are ticked to begin with
        expect(within(dialog).getByRole("checkbox", { name: "Facebook" })).toBeChecked();
        expect(within(dialog).getByRole("checkbox", { name: "Instagram" })).toBeChecked();

        await fill(dialog);
        expect(download).toBeEnabled();
        expect(email).toBeEnabled();
        await userEvent.click(within(dialog).getByRole("checkbox", { name: "Facebook" }));
        await userEvent.click(within(dialog).getByRole("checkbox", { name: "Instagram" }));
        expect(download).toBeDisabled();
        expect(within(dialog).getByText("Choose where it would be shown.")).toBeInTheDocument();
        await userEvent.click(within(dialog).getByRole("checkbox", { name: "Instagram" }));
        expect(download).toBeEnabled();
    });

    it("downloads exactly the letter that was typed, with no credit or day as nulls, and saves the file under the API's name", async () => {
        const { api, dialog } = await openFromPlan();
        await fill(dialog);
        await userEvent.click(within(dialog).getByRole("checkbox", { name: "Facebook" }));
        await userEvent.click(within(dialog).getByRole("button", { name: "Download PDF" }));
        await waitFor(() => expect(api.box.calls).toHaveLength(1));
        expect(api.box.calls[0]).toEqual({ path: "pdf", body: {
            clientName: "The Rizk family", projectTitle: "Villa Rizk", whatIsShared: "photographs of the finished house",
            platforms: ["instagram"], credit: null, replyBy: null,
        } });
        await waitFor(() => expect(saved).toEqual(["permission-to-share-villa-rizk.pdf"]));
        expect(await screen.findByText("Letter downloaded")).toBeInTheDocument();
    });

    it("sends the credit and the day when they are given", async () => {
        const { api, dialog } = await openFromPlan();
        await fill(dialog);
        await userEvent.type(within(dialog).getByLabelText("How we would name them"), "Villa of the Rizk family");
        await userEvent.type(within(dialog).getByLabelText("Answer hoped for by"), "Dec 20, 2026");
        await userEvent.tab();
        await userEvent.click(within(dialog).getByRole("button", { name: "Download PDF" }));
        await waitFor(() => expect(api.box.calls).toHaveLength(1));
        expect(api.box.calls[0].body).toMatchObject({ credit: "Villa of the Rizk family", replyBy: "2026-12-20", platforms: ["facebook", "instagram"] });
    });

    it("emails the letter with the client's address and a few words, then closes", async () => {
        const { api, dialog } = await openFromPlan();
        await fill(dialog);
        await userEvent.click(within(dialog).getByRole("button", { name: "Email it" }));
        const send = within(dialog).getByRole("button", { name: "Send" });
        expect(send).toBeDisabled();
        await userEvent.type(within(dialog).getByLabelText("Client's email"), "rizk@example.com");
        await userEvent.type(within(dialog).getByLabelText("A few words of your own"), "Hello, a small request.");
        await userEvent.click(send);
        await waitFor(() => expect(api.box.calls).toHaveLength(1));
        expect(api.box.calls[0]).toEqual({ path: "send", body: {
            letter: { clientName: "The Rizk family", projectTitle: "Villa Rizk", whatIsShared: "photographs of the finished house", platforms: ["facebook", "instagram"], credit: null, replyBy: null },
            to: "rizk@example.com", message: "Hello, a small request.",
        } });
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Permission letter" })).toBeNull());
        expect(await screen.findByText("Letter sent")).toBeInTheDocument();
    });

    it("shows the API's refusals under their fields, on the PDF and on the send (where the letter's own fields carry a prefix)", async () => {
        const { api, dialog } = await openFromPlan();
        await fill(dialog);
        api.box.refuse = { status: 400, body: { type: "validation", code: "validation_failed", message: "One or more values are not valid.", errors: { projectTitle: ["That project name is not allowed."] } } };
        await userEvent.click(within(dialog).getByRole("button", { name: "Download PDF" }));
        expect(await within(dialog).findByText("That project name is not allowed.")).toBeInTheDocument();

        await userEvent.click(within(dialog).getByRole("button", { name: "Email it" }));
        await userEvent.type(within(dialog).getByLabelText("Client's email"), "rizk@example.com");
        api.box.refuse = { status: 400, body: { type: "validation", code: "validation_failed", message: "One or more values are not valid.",
            errors: { "Letter.ClientName": ["The name has a problem."], to: ["That email address is not valid."], message: ["The words are too long."] } } };
        await userEvent.click(within(dialog).getByRole("button", { name: "Send" }));
        expect(await within(dialog).findByText("The name has a problem.")).toBeInTheDocument();
        expect(within(dialog).getByText("That email address is not valid.")).toBeInTheDocument();
        expect(within(dialog).getByText("The words are too long.")).toBeInTheDocument();
        expect(screen.getByRole("dialog", { name: "Permission letter" })).toBeInTheDocument();
    });

    it("shows the API's message and stays open when the email can't be sent or the limit is reached", async () => {
        const { api, dialog } = await openFromPlan();
        await fill(dialog);
        await userEvent.click(within(dialog).getByRole("button", { name: "Email it" }));
        await userEvent.type(within(dialog).getByLabelText("Client's email"), "rizk@example.com");
        api.box.refuse = { status: 503, body: { type: "unavailable", code: "email_delivery_failed", message: "The email couldn't be sent. Try again later." } };
        await userEvent.click(within(dialog).getByRole("button", { name: "Send" }));
        expect(await within(dialog).findByText("The email couldn't be sent. Try again later.")).toBeInTheDocument();
        expect(screen.getByRole("dialog", { name: "Permission letter" })).toBeInTheDocument();

        api.box.refuse = { status: 429, body: { type: "too_many_requests", code: "too_many_requests", message: "Too many requests. Wait a moment." } };
        await userEvent.click(within(dialog).getByRole("button", { name: "Download PDF" }));
        expect(await within(dialog).findByText("Too many requests. Wait a moment.")).toBeInTheDocument();
    });
});

describe("where the permission letter opens", () => {
    it("is on a campaign's page, with the project's title filled in and nothing else", async () => {
        const live = liveCampaigns(campaignsOf([]), campaignOf(3, "Villa Beirut opening"));
        renderApp("/social/campaigns/3", maya, ...live.handlers, ...letterApi().handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Permission letter" }));
        const dialog = await screen.findByRole("dialog", { name: "Permission letter" });
        expect(within(dialog).getByLabelText("Project")).toHaveValue("Villa Beirut");
        expect(within(dialog).getByLabelText("To")).toHaveValue("");
        expect(within(dialog).getByLabelText("What we would share")).toHaveValue("");
    });

    it("leaves the project empty when the campaign has none the caller can see", async () => {
        const live = liveCampaigns(campaignsOf([]), campaignOf(3, "Team stories", { websiteProject: null, project: null }));
        renderApp("/social/campaigns/3", maya, ...live.handlers, ...letterApi().handlers);
        await userEvent.click(await screen.findByRole("button", { name: "Permission letter" }));
        expect(within(await screen.findByRole("dialog", { name: "Permission letter" })).getByLabelText("Project")).toHaveValue("");
    });

    it("is absent for someone who may only look, on the plan and on a campaign", async () => {
        const live = liveCampaigns(campaignsOf([], { canManage: false }), campaignOf(3, "Villa Beirut opening", { canManage: false }));
        renderApp("/social/campaigns", viewer, ...live.handlers);
        await screen.findByText("No campaigns yet");
        expect(screen.queryByRole("button", { name: "Permission letter" })).toBeNull();
    });

    it("is absent from a campaign's page for someone who may only look", async () => {
        const live = liveCampaigns(campaignsOf([]), campaignOf(3, "Villa Beirut opening", { canManage: false }));
        renderApp("/social/campaigns/3", viewer, ...live.handlers);
        await screen.findByRole("heading", { name: "Villa Beirut opening" });
        expect(screen.queryByRole("button", { name: "Permission letter" })).toBeNull();
    });
});
