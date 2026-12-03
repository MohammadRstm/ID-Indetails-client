import { http, HttpResponse, type RequestHandler } from "msw";
import type { SocialAsset, SocialAssets } from "./libraryApi";

/** What the Library's tests share: the API's shapes as small builders, and a mock of the list that a test can change. */

export const assetsPath = "/api/social/assets";

/** A ready picture, uploaded by Maya at 1,200 × 800 and kept until March, unless a test says otherwise. */
export const assetOf = (id: number, name: string, change: Partial<SocialAsset> = {}): SocialAsset => ({
    id, kind: "photo", status: "ready", failureNote: null, source: "upload", name, width: 1200, height: 800,
    originalBytes: 2_500_000, storedBytes: 400_000, hasOriginal: false, note: null, credit: null,
    uploadedBy: { id: 7, name: "Maya" }, createdAt: "2026-12-01T09:00:00Z", deletesOn: "2027-03-03",
    inUse: false, thumbnailUrl: `/api/content-store/thumbnails/${id}`,
    ...change,
});

/** The library's list as the API answers it, to a social:manage holder with storage set up, unless a test says otherwise. */
export const libraryOf = (items: SocialAsset[], change: Partial<SocialAssets> = {}): SocialAssets => ({
    items, page: 1, pageSize: 60, totalCount: items.length, usage: { items: items.length, bytes: 3_200_000 },
    storageReady: true, canManage: true, retentionDays: 365, acceptedExtensions: ["jpg", "jpeg", "png", "webp"], maxBytes: 67_108_864,
    linksExpireAt: "2099-01-01T00:00:00Z",
    ...change,
});

/** The list endpoint answering what `box.library` holds now, and keeping the queries it was asked: a test changes the list as the API would. */
export function liveLibrary(initial: SocialAssets) {
    const box = { library: initial, asked: [] as URLSearchParams[] };
    const handler: RequestHandler = http.get(assetsPath, ({ request }) => {
        box.asked.push(new URL(request.url).searchParams);
        return HttpResponse.json(box.library);
    });
    return { box, handler };
}

/** The list endpoint always answering the same. */
export const servedLibrary = (library: SocialAssets) => http.get(assetsPath, () => HttpResponse.json(library));
