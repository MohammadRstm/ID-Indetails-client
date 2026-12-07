import type { Schemas } from "@/api/types";
import type { SocialPostMedia } from "../postsApi";

export type Shape = Schemas["SocialShape"];

/** The crop shapes a feed picture may have (the API takes 4:5 to 1.91:1); a story's is fixed at 9:16. */
export const FEED_RATIOS = [
    { label: "4:5", ratio: 4 / 5 },
    { label: "1:1", ratio: 1 },
    { label: "1.91:1", ratio: 1.91 },
] as const;
export const STORY_RATIO = { label: "9:16", ratio: 9 / 16 } as const;

/** The longest side an edited picture is sent with, and the most characters the API keeps of the editor's saved state. */
export const MAX_EDGE = 4096;
export const MAX_STATE_CHARS = 512_000;
export const JPEG_QUALITY = 0.92;

export const SHAPE_WORD: Record<Shape, string> = { feed: "feed", vertical: "story" };

/** The shapes a post's pictures go out in: a feed picture for a place that takes the feed, a vertical one for a story. */
export function shapesOf(post: { targets: { placement: string }[] }): Shape[] {
    const shapes: Shape[] = [];
    if (post.targets.some((t) => t.placement === "feed")) shapes.push("feed");
    if (post.targets.some((t) => t.placement === "story")) shapes.push("vertical");
    return shapes;
}

/** The crop shapes offered for a shape of picture. */
export const ratiosFor = (shape: Shape) => (shape === "vertical" ? [STORY_RATIO] : [...FEED_RATIOS]);

/** Of the feed shapes, the one nearest the picture's own (compared by proportion, so wide and tall weigh the same). */
export function nearestRatio(shape: Shape, width: number | null, height: number | null): number {
    if (shape === "vertical") return STORY_RATIO.ratio;
    if (!width || !height) return 1;
    const own = Math.log(width / height);
    return FEED_RATIOS.reduce((best, r) => (Math.abs(Math.log(r.ratio) - own) < Math.abs(Math.log(best.ratio) - own) ? r : best)).ratio;
}

/** The ready file a picture has for a shape: its edit, or the automatic fit. */
export const renderOf = (media: Pick<SocialPostMedia, "feedRender" | "verticalRender">, shape: Shape) =>
    shape === "vertical" ? media.verticalRender : media.feedRender;

/** Whether a picture's file for a shape is one somebody edited. */
export const isEdited = (media: Pick<SocialPostMedia, "feedRender" | "verticalRender">, shape: Shape) => !!renderOf(media, shape)?.edited;

/** A size brought down to fit within `max` on its longest side, in whole pixels; a size that fits is left alone. */
export function fitWithin(width: number, height: number, max = MAX_EDGE): { width: number; height: number } {
    const longest = Math.max(width, height);
    if (longest <= max) return { width, height };
    const scale = max / longest;
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The bytes of a `data:` address, as a file of its own type. */
export function dataUrlToBlob(dataUrl: string): Blob {
    const comma = dataUrl.indexOf(",");
    const meta = dataUrl.slice(5, comma);
    const type = meta.split(";")[0] || "application/octet-stream";
    const bytes = atob(dataUrl.slice(comma + 1));
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) out[i] = bytes.charCodeAt(i);
    return new Blob([out], { type });
}

/** What stands in the saved state for the logo's picture, which can't be kept as an object. */
const LOGO_MARK = "logo";

/**
 * The editor's state as the text that is kept. A picture put on the edit (only ever the logo) is an element the editor
 * holds, which text can't carry, so it is saved as a mark; the picture's own address is left out, as it runs out.
 */
export function stateText(state: unknown): string | null {
    try {
        const text = JSON.stringify(state, (key, value: unknown) => {
            if (key === "imgSrc") return undefined;
            return key === "image" && value !== null && typeof value === "object" ? LOGO_MARK : value;
        });
        return text && text.length <= MAX_STATE_CHARS ? text : null;
    } catch {
        return null;
    }
}

/** The saved state again as the editor takes it, with the logo's picture back in place (or taken out when the company has none now). Null when it isn't a state at all. */
export function stateFromText(text: string | null, logo: HTMLImageElement | null): object | null {
    if (!text) return null;
    let state: unknown;
    try {
        state = JSON.parse(text);
    } catch {
        return null;
    }
    if (state === null || typeof state !== "object" || Array.isArray(state)) return null;
    const copy = { ...(state as Record<string, unknown>) };
    delete copy.imgSrc;
    const annotations = copy.annotations;
    if (annotations && typeof annotations === "object") {
        copy.annotations = Object.fromEntries(
            Object.entries(annotations as Record<string, Record<string, unknown>>)
                .filter(([, a]) => a?.image !== LOGO_MARK || logo)
                .map(([id, a]) => [id, a?.image === LOGO_MARK ? { ...a, image: logo } : a]),
        );
    }
    return copy;
}

/** The feed shape a saved state was cropped to, when it is one the editor offers. */
export function savedRatio(state: object | null): number | null {
    const ratio = (state as { adjustments?: { crop?: { ratio?: unknown } } } | null)?.adjustments?.crop?.ratio;
    return typeof ratio === "number" ? FEED_RATIOS.find((r) => Math.abs(r.ratio - ratio) < 0.01)?.ratio ?? null : null;
}

/** The state with its crop set to a shape again, so the editor works the size out afresh and everything else the person did stays. */
export function withRatio(state: unknown, ratio: number): object {
    const now = (state ?? {}) as { adjustments?: Record<string, unknown> };
    return { ...now, adjustments: { ...now.adjustments, crop: { ratio } } };
}
