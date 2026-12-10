import { http, HttpResponse, type RequestHandler } from "msw";
import type { SocialIdeas } from "../campaigns/campaignsApi";
import type { CalendarPost, GridPost, SocialCalendar, SocialGrid } from "./calendarApi";

/** What the calendar's tests share: the API's shapes as small builders, and a calendar that answers what a test puts in it. */

export const calendarPath = "/api/social/calendar";
export const planPath = "/api/social/plan-runs";

/** A scheduled Instagram post at 9:00 on a day, that the caller may move, unless a test says otherwise. */
export const itemOf = (id: number, day: string, change: Partial<CalendarPost> = {}): CalendarPost => ({
    id, status: "scheduled", at: `${day}T07:00:00Z`, day, time: "09:00", caption: `Post number ${id}`, pillar: null, pictures: 1,
    thumbnailUrl: `/api/content-store/thumbnails/${id}`, targets: [{ platform: "instagram", placement: "feed", status: "pending" }],
    byProton: false, canMove: true, ...change,
});

export const calendarOf = (items: CalendarPost[], change: Partial<SocialCalendar> = {}): SocialCalendar => ({
    from: "2026-01-01", to: "2026-01-01", items, holidays: [], canManage: true, canPublish: false, linksExpireAt: "2099-01-01T00:00:00Z", ...change,
});

export const squareOf = (id: number, change: Partial<GridPost> = {}): GridPost => ({
    id, status: "published", at: "2026-12-01T09:00:00Z", caption: `Square ${id}`, thumbnailUrl: `/api/content-store/thumbnails/${id}`, ...change,
});

export const gridOf = (change: Partial<SocialGrid> = {}): SocialGrid => ({
    accountName: "idindetails", upcoming: [], published: [], linksExpireAt: "2099-01-01T00:00:00Z", ...change,
});

/** The calendar answering `box.calendar` for whatever days are asked, keeping each `from` and `to`; and the grid answering `box.grid`. */
export function liveCalendar(initial: SocialCalendar = calendarOf([]), grid: SocialGrid = gridOf()) {
    const box = { calendar: initial, grid, asked: [] as { from: string; to: string }[], gridAsked: 0, ideas: { websiteProjects: [], holidays: [] } as SocialIdeas };
    const handlers: RequestHandler[] = [
        http.get("/api/social/ideas", () => HttpResponse.json(box.ideas)),
        // no plan run yet; the plan tests answer their own
        http.get(`${planPath}/current`, () => new HttpResponse(null, { status: 204 })),
        http.get(calendarPath, ({ request }) => {
            const url = new URL(request.url);
            box.asked.push({ from: url.searchParams.get("from")!, to: url.searchParams.get("to")! });
            return HttpResponse.json(box.calendar);
        }),
        http.get(`${calendarPath}/grid`, () => {
            box.gridAsked += 1;
            return HttpResponse.json(box.grid);
        }),
    ];
    return { box, handlers };
}
