import { http, HttpResponse, type RequestHandler } from "msw";
import type { AccountAnalytics, Figures, PostAnalytics, PostFiguresRow, SocialAnalytics } from "./analyticsApi";

/** What the analytics tests share: the API's shapes as small builders, and an API that answers what a test puts in it. */

export const analyticsPath = "/api/social/analytics";

/** A post's figures with every figure given, unless a test says otherwise. */
export const figuresOf = (change: Partial<Figures> = {}): Figures => ({
    reach: 1200, views: 3400, likes: 80, comments: 6, shares: 4, saves: 10, interactions: 100, ...change,
});

/** An Instagram feed post that went out on 1 December 2026, with its figures read, unless a test says otherwise. */
export const rowOf = (postId: number, change: Partial<PostFiguresRow> = {}): PostFiguresRow => ({
    postId, targetId: 500 + postId, platform: "instagram", placement: "feed", publishedAt: "2026-12-01T07:00:00Z", day: "2026-12-01",
    caption: `Post number ${postId}`, pillar: null, thumbnailUrl: `/api/content-store/thumbnails/${postId}`,
    permalink: `https://www.instagram.com/p/post${postId}/`, figures: figuresOf(), ...change,
});

export const accountOf = (accountId: number, change: Partial<AccountAnalytics> = {}): AccountAnalytics => ({
    accountId, platform: accountId === 1 ? "facebook" : "instagram", name: accountId === 1 ? "ID InDetails" : "idindetails",
    followers: 5400, followersChange: 12, reach: 20000, views: 41000,
    series: [{ day: "2026-12-01", followers: 5388 }, { day: "2026-12-02", followers: 5400 }],
    ...change,
});

/** A report of the span asked for with two accounts, two platforms, two posts and a top post, read a few minutes ago. */
export const reportOf = (change: Partial<SocialAnalytics> = {}): SocialAnalytics => ({
    from: "2026-11-11", to: "2026-12-10", configured: true, lastReadAt: new Date(Date.now() - 3 * 60_000).toISOString(),
    accounts: [accountOf(1, { followers: 800, followersChange: -3, reach: null, views: null, series: [{ day: "2026-12-02", followers: 800 }] }), accountOf(2)],
    totals: [
        { platform: "facebook", posts: 3, reach: 900, views: 1500, interactions: 40 },
        { platform: "instagram", posts: 5, reach: 4200, views: 9000, interactions: 310 },
    ],
    posts: [rowOf(1), rowOf(2, { figures: null, caption: "Fresh off the press" }), rowOf(3, { figures: figuresOf({ views: null, saves: null }), platform: "facebook", placement: "story", permalink: null })],
    top: [rowOf(1)],
    linksExpireAt: "2099-01-01T00:00:00Z",
    ...change,
});

export const postReportOf = (change: Partial<PostAnalytics> = {}): PostAnalytics => ({
    postId: 7, lastReadAt: new Date(Date.now() - 60 * 60_000).toISOString(),
    targets: [
        { targetId: 70, platform: "instagram", placement: "feed", permalink: "https://www.instagram.com/p/x/", publishedAt: "2026-12-01T07:00:00Z", latest: figuresOf({ saves: null }),
            history: [{ day: "2026-12-01", figures: figuresOf({ interactions: 20 }) }, { day: "2026-12-02", figures: figuresOf({ interactions: 100 }) }] },
        { targetId: 71, platform: "facebook", placement: "feed", permalink: null, publishedAt: "2026-12-01T07:00:00Z", latest: null, history: [] },
    ],
    ...change,
});

/**
 * The analytics answering `box.report` for whatever span is asked (keeping each `from` and `to`), one post's figures
 * answering `box.post`, and a refresh that answers `box.refresh` or the refusal `box.refuse` (a post's read count is kept in `box.refreshed`).
 */
export function liveAnalytics(initial: SocialAnalytics = reportOf()) {
    const box = {
        report: initial,
        post: postReportOf(),
        asked: [] as { from: string; to: string }[],
        postAsked: 0,
        refreshed: 0,
        refresh: { read: 4, lastReadAt: "2026-12-10T08:00:00Z" },
        refuse: null as { status: number; body: object } | null,
    };
    const handlers: RequestHandler[] = [
        http.get(analyticsPath, ({ request }) => {
            const url = new URL(request.url);
            box.asked.push({ from: url.searchParams.get("from")!, to: url.searchParams.get("to")! });
            return HttpResponse.json(box.report);
        }),
        http.get(`${analyticsPath}/posts/:id`, () => { box.postAsked += 1; return HttpResponse.json(box.post); }),
        http.post(`${analyticsPath}/refresh`, () => {
            box.refreshed += 1;
            return box.refuse ? HttpResponse.json(box.refuse.body, { status: box.refuse.status }) : HttpResponse.json(box.refresh);
        }),
    ];
    return { box, handlers };
}
