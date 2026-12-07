import { http, HttpResponse, type RequestHandler } from "msw";
import { summaryOf } from "../posts/postsTestKit";
import type { CampaignBody, SocialCampaign, SocialCampaignSummary, SocialCampaigns } from "./campaignsApi";

/** What the campaigns' tests share: the API's shapes as small builders, and a mock of the campaigns that a test can change. */

export const campaignsPath = "/api/social/campaigns";

/** A campaign by Maya about a website project, with its posts counted, unless a test says otherwise. */
export const summaryOfCampaign = (id: number, name: string, change: Partial<SocialCampaignSummary> = {}): SocialCampaignSummary => ({
    id, name, brief: "Open house, the pool and the lobby", websiteProject: { id: 1, title: "Villa Beirut", pictureFileId: null }, project: null,
    posts: 0, drafts: 0, waiting: 0, out: 0, byProton: false, createdBy: { id: 7, name: "Maya" },
    createdAt: "2026-12-01T09:00:00Z", updatedAt: "2026-12-02T10:30:00Z", ...change,
});

export const campaignsOf = (items: SocialCampaignSummary[], change: Partial<SocialCampaigns> = {}): SocialCampaigns => ({ items, canManage: true, ...change });

/** A campaign in full, with three posts in the order the API gives them, unless a test says otherwise. */
export const campaignOf = (id: number, name: string, change: Partial<SocialCampaign> = {}): SocialCampaign => ({
    id, name, brief: "Open house, the pool and the lobby.\nThe whole brief, not only its start.", websiteProject: { id: 1, title: "Villa Beirut", pictureFileId: null }, project: null,
    byProton: false, createdBy: { id: 7, name: "Maya" }, createdAt: "2026-12-01T09:00:00Z", updatedAt: "2026-12-02T10:30:00Z",
    posts: [
        summaryOf(21, { caption: "The pool at dusk", status: "scheduled", scheduledAt: "2026-12-10T09:00:00Z" }),
        summaryOf(22, { caption: "The lobby", status: "draft", scheduledAt: null }),
    ],
    canManage: true, linksExpireAt: "2099-01-01T00:00:00Z", ...change,
});

const notFound = () => HttpResponse.json({ type: "not_found", code: "not_found", message: "Not found." }, { status: 404 });

/**
 * The campaigns as the API keeps them: the list, one campaign by its address, a POST that starts one (answered `201`), a
 * PUT that replaces one and a DELETE. Each body is kept in `box.saved`; `box.refuse` makes the next save refuse. A test changes
 * `box.list` and `box.one` as the API would.
 */
export function liveCampaigns(list: SocialCampaigns, one: SocialCampaign | null = null) {
    const box = {
        list,
        one,
        saved: [] as { method: "POST" | "PUT"; id?: number; body: CampaignBody }[],
        deleted: [] as number[],
        withdrawn: [] as number[],
        refuse: null as { status: number; body: object } | null,
        gets: 0,
    };
    const handlers: RequestHandler[] = [
        http.get(campaignsPath, () => { box.gets += 1; return HttpResponse.json(box.list); }),
        http.get(`${campaignsPath}/:id`, ({ params }) => (box.one && box.one.id === Number(params.id) ? HttpResponse.json(box.one) : notFound())),
        http.post(campaignsPath, async ({ request }) => {
            const body = (await request.json()) as CampaignBody;
            box.saved.push({ method: "POST", body });
            if (box.refuse) return HttpResponse.json(box.refuse.body, { status: box.refuse.status });
            return HttpResponse.json(campaignOf(9, body.name ?? "", { brief: body.brief ?? null, posts: [] }), { status: 201 });
        }),
        http.put(`${campaignsPath}/:id`, async ({ request, params }) => {
            const body = (await request.json()) as CampaignBody;
            box.saved.push({ method: "PUT", id: Number(params.id), body });
            if (box.refuse) return HttpResponse.json(box.refuse.body, { status: box.refuse.status });
            box.one = { ...(box.one ?? campaignOf(Number(params.id), "")), name: body.name ?? "", brief: body.brief ?? null };
            return HttpResponse.json(box.one);
        }),
        // moves its scheduled posts back to drafts and answers how many
        http.post(`${campaignsPath}/:id/withdraw`, ({ params }) => {
            box.withdrawn.push(Number(params.id));
            if (!box.one) return notFound();
            const moved = box.one.posts.filter((p) => p.status === "scheduled").length;
            box.one = { ...box.one, posts: box.one.posts.map((p) => (p.status === "scheduled" ? { ...p, status: "draft", scheduledAt: null, scheduledWithNotice: false } : p)) };
            return HttpResponse.json({ moved });
        }),
        http.delete(`${campaignsPath}/:id`, ({ params }) => {
            box.deleted.push(Number(params.id));
            box.one = null;
            return new HttpResponse(null, { status: 204 });
        }),
    ];
    return { box, handlers };
}
