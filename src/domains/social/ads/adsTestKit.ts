import { http, HttpResponse, type RequestHandler } from "msw";
import type { AdAction, AdCaps, AdDetail, AdRow, BoostBody, LeadForm, SocialAds, TargetingOption } from "./adsApi";

/** What the ads tests share: the API's shapes as small builders, and an API that answers what a test puts in it. */

export const adsPath = "/api/social/ads";

/** A boost made here of the Instagram post of post 7, seen, active, with a daily budget of $10, unless a test says otherwise. */
export const adOf = (id: number, change: Partial<AdRow> = {}): AdRow => ({
    id, name: `Boost ${id}`, goal: "seen", status: "active", fromHourline: true, currency: "USD", dailyBudget: 10, totalBudget: null,
    startsAt: "2026-12-01T08:00:00Z", endsAt: "2026-12-08T08:00:00Z", postId: 7, platform: "instagram", placement: "feed",
    permalink: "https://www.instagram.com/p/post7/", facebook: false, instagram: true,
    spend: 42.5, reach: 3200, impressions: 5100, clicks: 40, messages: 0, leads: 0,
    canPause: true, canResume: false, canStop: true, canRetry: false, errorMessage: null,
    ...change,
});

export const capsOf = (change: Partial<AdCaps> = {}): AdCaps => ({
    perBoost: 200, perMonth: 1000, plannedThisMonth: 350, spentThisMonth: 120.75, currency: "USD", minDailyBudget: 1, maxDays: 90, ...change,
});

/** The last 30 days with two campaigns (a boost, and a Messages campaign made in Ads Manager), connected, unless a test says otherwise. */
export const adsOf = (change: Partial<SocialAds> = {}): SocialAds => ({
    from: "2026-11-11", to: "2026-12-10", connected: true, lastReadAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    totals: { currency: "USD", spend: 1234.5, reach: 45000, impressions: 90000, clicks: 800, messages: 37, leads: 12, costPerMessage: 4.25, costPerLead: 18.5 },
    campaigns: [
        adOf(1),
        adOf(2, { name: "Winter chats", goal: "messages", fromHourline: false, postId: null, platform: null, placement: null, permalink: null, facebook: true, instagram: true, messages: 37, spend: 300, status: "paused", canPause: false, canResume: true }),
    ],
    caps: capsOf(),
    ...change,
});

/** One campaign in full: its audience in Beirut and Lebanon, and two days read, unless a test says otherwise. */
export const adDetailOf = (campaign: AdRow = adOf(1), change: Partial<AdDetail> = {}): AdDetail => ({
    campaign,
    audience: {
        places: [{ key: "LB", name: "Lebanon", kind: "country", radiusKm: null }, { key: "2391", name: "Beirut", kind: "city", radiusKm: 20 }],
        ageMin: 25, ageMax: 65, interests: [{ id: "6003", name: "Architecture" }], facebook: false, instagram: true,
    },
    housing: false, chat: null, leadFormName: null, metaStatus: "ACTIVE",
    days: [
        { day: "2026-12-01", spend: 20, reach: 1500, impressions: 2400, clicks: 18, messages: 0, leads: 0 },
        { day: "2026-12-02", spend: 22.5, reach: 1700, impressions: 2700, clicks: 22, messages: 0, leads: 0 },
    ],
    lastReadAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    ...change,
});

/**
 * The ads answering `box.ads` (keeping each query asked), a campaign answering `box.detail`, the caps saving into
 * `box.ads.caps`, an action answering `box.acted` (or `box.refuseAction`), and a boost answering `box.boosted` or the refusal `box.refuseBoost`.
 */
export function liveAds(initial: SocialAds = adsOf()) {
    const box = {
        ads: initial,
        asked: [] as Record<string, string>[],
        detail: adDetailOf(),
        actions: [] as AdAction[],
        acted: null as AdDetail | null,
        refuseAction: null as { status: number; body: object } | null,
        capsSent: [] as object[],
        boosts: [] as BoostBody[],
        boosted: null as AdDetail | null,
        refuseBoost: null as { status: number; body: object } | null,
        places: [
            { key: "LB", name: "Lebanon", placeKind: "country", countryCode: "LB" },
            { key: "2391", name: "Beirut", placeKind: "city", countryCode: "LB" },
        ] as TargetingOption[],
        interests: [{ key: "6003", name: "Architecture", placeKind: null, countryCode: null }] as TargetingOption[],
        forms: [{ id: "900", name: "Villa enquiry", active: true }, { id: "901", name: "Old form", active: false }] as LeadForm[],
        refreshed: 0,
    };
    const handlers: RequestHandler[] = [
        http.get(adsPath, ({ request }) => {
            box.asked.push(Object.fromEntries(new URL(request.url).searchParams));
            return HttpResponse.json(box.ads);
        }),
        http.post(`${adsPath}/refresh`, () => { box.refreshed += 1; return HttpResponse.json({ read: 2, lastReadAt: new Date().toISOString() }); }),
        http.put(`${adsPath}/caps`, async ({ request }) => {
            const body = (await request.json()) as { perBoost: number | null; perMonth: number | null };
            box.capsSent.push(body);
            box.ads = { ...box.ads, caps: { ...box.ads.caps, ...body } };
            return HttpResponse.json(box.ads.caps);
        }),
        http.get(`${adsPath}/targeting`, ({ request }) => {
            const url = new URL(request.url);
            const list = url.searchParams.get("kind") === "interest" ? box.interests : box.places;
            const q = (url.searchParams.get("q") ?? "").toLowerCase();
            return HttpResponse.json(list.filter((o) => o.name.toLowerCase().includes(q)));
        }),
        http.get(`${adsPath}/lead-forms`, () => HttpResponse.json(box.forms)),
        http.post(`${adsPath}/boosts`, async ({ request }) => {
            box.boosts.push((await request.json()) as BoostBody);
            if (box.refuseBoost) return HttpResponse.json(box.refuseBoost.body, { status: box.refuseBoost.status });
            return HttpResponse.json(box.boosted ?? adDetailOf(adOf(9, { status: "in_review", name: "Boost of the villa" })));
        }),
        http.get(`${adsPath}/:id`, () => HttpResponse.json(box.detail)),
        http.post(`${adsPath}/:id/:action`, ({ params }) => {
            box.actions.push(params.action as AdAction);
            if (box.refuseAction) return HttpResponse.json(box.refuseAction.body, { status: box.refuseAction.status });
            const next = box.acted ?? box.detail;
            box.detail = next;
            return HttpResponse.json(next);
        }),
    ];
    return { box, handlers };
}
