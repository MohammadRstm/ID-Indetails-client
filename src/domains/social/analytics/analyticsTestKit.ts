import { http, HttpResponse, type RequestHandler } from "msw";
import type { Audience, Content, Figures, Publishing, Kpi, Overview, PlatformOverview, PostAnalytics, PostCard, TargetAnalytics } from "./analyticsApi";

/** What the analytics tests share: the API's shapes as small builders, and an API that answers what a test puts in it. */

export const analyticsPath = "/api/social/analytics";

/** A post's figures with every figure given, unless a test says otherwise. */
export const figuresOf = (change: Partial<Figures> = {}): Figures => ({
    reach: 1200, views: 3400, likes: 80, comments: 6, shares: 4, saves: 10, interactions: 100, ...change,
});

/** An Instagram picture that went out on 1 December 2026, read, and 1.8 times its usual, unless a test says otherwise. */
export const cardOf = (postId: number, change: Partial<PostCard> = {}): PostCard => ({
    postId, targetId: 500 + postId, platform: "instagram", placement: "feed", format: "picture", publishedAt: "2026-12-01T07:00:00Z", day: "2026-12-01",
    ageDays: 9, caption: `Post number ${postId}`, pillar: "Projects", campaignId: null, campaignName: null,
    thumbnailUrl: `/api/content-store/thumbnails/${postId}`, permalink: `https://www.instagram.com/p/post${postId}/`, boosted: false,
    figures: figuresOf(), interactionRate: 8.33, standing: "above", againstUsual: 1.8, usualReach: 667, usualSample: 9, ...change,
});

export const kpiOf = (value: number | null, previous: number | null = null, changePercent: number | null = null): Kpi => ({
    value, previous, change: value != null && previous != null ? value - previous : null, changePercent,
});

export const platformOf = (accountId: number, change: Partial<PlatformOverview> = {}): PlatformOverview => ({
    accountId, platform: accountId === 1 ? "facebook" : "instagram", name: accountId === 1 ? "ID InDetails" : "idindetails",
    followers: kpiOf(5400, 5388, 0.2), reach: kpiOf(1900, 1520, 25), reachKind: "daily_average", views: kpiOf(41000, 45000, -8.9),
    interactions: kpiOf(310, 250, 24), interactionRate: kpiOf(8.33, 7.1, 17.3), rateSample: 6, rateConfidence: "early_signal", posts: kpiOf(5, 4, 25),
    days: [
        { day: "2026-12-08", followers: 5388, netFollowers: null, reach: 1800, views: 20000, posts: 0 },
        { day: "2026-12-09", followers: null, netFollowers: null, reach: null, views: null, posts: 1 },
        { day: "2026-12-10", followers: 5400, netFollowers: 12, reach: 2000, views: 21000, posts: 2 },
    ],
    ...change,
});

/** The Overview of the span asked for: Facebook with little to show, Instagram with everything, read a few minutes ago. */
export const overviewOf = (change: Partial<Overview> = {}): Overview => ({
    from: "2026-11-13", to: "2026-12-10", previousFrom: "2026-10-16", previousTo: "2026-11-12", configured: true,
    lastReadAt: new Date(Date.now() - 3 * 60_000).toISOString(), stale: false,
    platforms: [
        platformOf(1, {
            followers: kpiOf(800, 803, -0.4), reach: kpiOf(3100), reachKind: "period", views: kpiOf(null), interactions: kpiOf(40), interactionRate: kpiOf(null),
            rateSample: 0, rateConfidence: "not_enough", posts: kpiOf(3, 3, 0), days: [{ day: "2026-12-10", followers: 800, netFollowers: null, reach: null, views: null, posts: 0 }],
        }),
        platformOf(2),
    ],
    best: cardOf(1), weakest: cardOf(4, { caption: "A quiet one", standing: "below", againstUsual: 0.5 }),
    linksExpireAt: "2099-01-01T00:00:00Z",
    ...change,
});

/** The Content tab of the span asked for: two formats and two pillars on Instagram, one format on Facebook, four posts. */
export const contentOf = (change: Partial<Content> = {}): Content => ({
    from: "2026-11-13", to: "2026-12-10", configured: true, lastReadAt: new Date(Date.now() - 3 * 60_000).toISOString(), stale: false,
    formats: [
        { platform: "facebook", format: "picture", posts: 3, medianReach: null, medianViews: 500, interactionRate: null, sample: 2, confidence: "not_enough" },
        { platform: "instagram", format: "picture", posts: 6, medianReach: 1200, medianViews: 3400, interactionRate: 8.33, sample: 6, confidence: "early_signal" },
        { platform: "instagram", format: "reel", posts: 16, medianReach: 4100, medianViews: 9000, interactionRate: 5.2, sample: 15, confidence: "reliable" },
    ],
    pillars: [
        { platform: "instagram", pillar: "Projects", posts: 8, medianReach: 2100, medianViews: 5000, interactionRate: 7.4, sample: 8, confidence: "early_signal" },
        { platform: "instagram", pillar: null, posts: 2, medianReach: 300, medianViews: 700, interactionRate: 2, sample: 2, confidence: "not_enough" },
    ],
    posts: [
        cardOf(1),
        cardOf(2, { figures: null, interactionRate: null, caption: "Fresh off the press", standing: "settling", againstUsual: null, ageDays: 0, pillar: "Studio" }),
        cardOf(3, { figures: figuresOf({ reach: null, views: null, saves: null }), interactionRate: null, platform: "facebook", placement: "story", format: "story", permalink: null, standing: "unknown", againstUsual: null }),
        cardOf(4, { caption: "A quiet one", standing: "below", againstUsual: 0.5, format: "reel", placement: "reel", boosted: false }),
    ],
    linksExpireAt: "2099-01-01T00:00:00Z",
    ...change,
});

/** The Audience tab: Instagram with all three audiences and its discovery, Facebook too small to be described yet. */
export const audienceOf = (change: Partial<Audience> = {}): Audience => ({
    from: "2026-11-13", to: "2026-12-10", configured: true, lastReadAt: new Date(Date.now() - 3 * 60_000).toISOString(), stale: false,
    accounts: [
        { accountId: 1, platform: "facebook", name: "ID InDetails", followers: 64, followersNeeded: 100, snapshotDay: null, nextSnapshotDay: null, groups: [], discovery: null },
        {
            accountId: 2, platform: "instagram", name: "idindetails", followers: 5400, followersNeeded: 100, snapshotDay: "2026-12-07", nextSnapshotDay: "2026-12-14",
            groups: [
                {
                    audience: "followers",
                    countries: [{ key: "LB", value: 3600, share: 72 }, { key: "AE", value: 900, share: 18 }, { key: "Other", value: 500, share: 10 }],
                    cities: [{ key: "Beirut, Lebanon", value: 2100, share: 63.2 }],
                    ages: [{ band: "18-24", women: 300, men: 200, unknown: 0, share: 12.5 }, { band: "25-34", women: 2000, men: 1400, unknown: 100, share: 87.5 }],
                },
                { audience: "reached", countries: [{ key: "SA", value: 4000, share: 40 }, { key: "LB", value: 3500, share: 35 }], cities: [], ages: [] },
            ],
            discovery: {
                daysRead: 2,
                reach: { followers: 700, nonFollowers: 1200, nonFollowerShare: 63.2 },
                views: { followers: null, nonFollowers: null, nonFollowerShare: null },
                viewsByType: [{ key: "REEL", value: 3000, share: 57.7 }, { key: "POST", value: 2200, share: 42.3 }],
                days: [
                    { day: "2026-12-09", reachFollowers: 650, reachNonFollowers: 1100, viewsFollowers: null, viewsNonFollowers: null },
                    { day: "2026-12-10", reachFollowers: 750, reachNonFollowers: 1300, viewsFollowers: null, viewsNonFollowers: null },
                ],
            },
        },
    ],
    ...change,
});

/** The Publishing tab: Instagram with one window and a thin block, Facebook with nothing to recommend. */
export const publishingOf = (change: Partial<Publishing> = {}): Publishing => ({
    from: "2026-11-13", to: "2026-12-10", slotsFrom: "2025-12-10", slotHours: 3, configured: true,
    lastReadAt: new Date(Date.now() - 3 * 60_000).toISOString(), stale: false,
    accounts: [
        {
            accountId: 1, platform: "facebook", name: "ID InDetails", compared: 2,
            slots: [{ weekday: "monday", hour: 9, posts: 3, sample: 2, medianAgainstUsual: 1.1, confidence: "not_enough" }], windows: [],
            consistency: { posts: 0, postsPerWeek: 0, longestGapDays: null, weeks: [{ weekStart: "2026-12-07", posts: 0, netFollowers: null }] },
        },
        {
            accountId: 2, platform: "instagram", name: "idindetails", compared: 31,
            slots: [
                { weekday: "thursday", hour: 18, posts: 17, sample: 15, medianAgainstUsual: 1.6, confidence: "reliable" },
                { weekday: "tuesday", hour: 12, posts: 8, sample: 7, medianAgainstUsual: 0.7, confidence: "early_signal" },
                { weekday: "sunday", hour: 9, posts: 2, sample: 2, medianAgainstUsual: 2.4, confidence: "not_enough" },
            ],
            windows: [{ weekday: "thursday", hour: 18, posts: 17, sample: 15, medianAgainstUsual: 1.6, confidence: "reliable" }],
            consistency: {
                posts: 9, postsPerWeek: 2.3, longestGapDays: 6,
                weeks: [{ weekStart: "2026-11-30", posts: 4, netFollowers: 12 }, { weekStart: "2026-12-07", posts: 5, netFollowers: null }],
            },
        },
    ],
    ...change,
});

const targetOf = (change: Partial<TargetAnalytics>): TargetAnalytics => ({
    targetId: 70, platform: "instagram", placement: "feed", permalink: null, publishedAt: "2026-12-01T07:00:00Z", latest: null, history: [],
    format: "picture", boosted: false, ageDays: 9, interactionRate: null, standing: "unknown", againstUsual: null, detail: null, curve: null, ...change,
});

export const postReportOf = (change: Partial<PostAnalytics> = {}): PostAnalytics => ({
    postId: 7, lastReadAt: new Date(Date.now() - 60 * 60_000).toISOString(),
    targets: [
        targetOf({
            permalink: "https://www.instagram.com/p/x/", latest: figuresOf({ saves: null }), interactionRate: 8.33, standing: "above", againstUsual: 1.8,
            history: [{ day: "2026-12-01", figures: figuresOf({ interactions: 20 }) }, { day: "2026-12-02", figures: figuresOf({ interactions: 100 }) }],
            detail: {
                reposts: 3, profileVisits: 21, follows: null, linkClicks: null, clicks: null, replies: null, navForward: null, navBack: null, navExit: null,
                navNext: null, watchMsAvg: 6400, watchMsTotal: null, skipRate: null, plays: null,
            },
            curve: [
                { ageDays: 1, reach: 400, interactions: 20, usualReach: 300, usualSample: 9 }, { ageDays: 3, reach: 900, interactions: 60, usualReach: 520, usualSample: 9 },
                { ageDays: 7, reach: 1200, interactions: 100, usualReach: 667, usualSample: 8 }, { ageDays: 28, reach: null, interactions: null, usualReach: null, usualSample: 0 },
            ],
        }),
        targetOf({ targetId: 71, platform: "facebook" }),
    ],
    ...change,
});

/**
 * The analytics answering each tab from `box` (`overview`, `content`, `audience`, `publishing`) for whatever span is asked (keeping each ask), one post's
 * figures answering `box.post`, and a refresh that answers `box.refresh` or the refusal `box.refuse`.
 */
export function liveAnalytics(initial: { overview?: Overview; content?: Content; audience?: Audience; publishing?: Publishing } = {}) {
    const box = {
        overview: initial.overview ?? overviewOf(),
        content: initial.content ?? contentOf(),
        audience: initial.audience ?? audienceOf(),
        publishing: initial.publishing ?? publishingOf(),
        post: postReportOf(),
        asked: [] as { tab: string; from: string; to: string; platform: string | null }[],
        postAsked: 0,
        refreshed: 0,
        refresh: { read: 4, lastReadAt: "2026-12-10T08:00:00Z" },
        refuse: null as { status: number; body: object } | null,
    };
    const ask = (tab: string, request: Request) => {
        const url = new URL(request.url);
        box.asked.push({ tab, from: url.searchParams.get("from")!, to: url.searchParams.get("to")!, platform: url.searchParams.get("platform") });
    };
    const handlers: RequestHandler[] = [
        http.get(`${analyticsPath}/overview`, ({ request }) => { ask("overview", request); return HttpResponse.json(box.overview); }),
        http.get(`${analyticsPath}/content`, ({ request }) => { ask("content", request); return HttpResponse.json(box.content); }),
        http.get(`${analyticsPath}/audience`, ({ request }) => { ask("audience", request); return HttpResponse.json(box.audience); }),
        http.get(`${analyticsPath}/publishing`, ({ request }) => { ask("publishing", request); return HttpResponse.json(box.publishing); }),
        http.get(`${analyticsPath}/posts/:id`, () => { box.postAsked += 1; return HttpResponse.json(box.post); }),
        http.post(`${analyticsPath}/refresh`, () => {
            box.refreshed += 1;
            return box.refuse ? HttpResponse.json(box.refuse.body, { status: box.refuse.status }) : HttpResponse.json(box.refresh);
        }),
    ];
    return { box, handlers };
}
