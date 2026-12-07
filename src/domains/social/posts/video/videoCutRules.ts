import type { SocialPostLimits, SocialPostTarget, SocialVideoCut, SocialVideoCutBody } from "../postsApi";
import { whereOf } from "../postRules";

/** What the cut window's boxes hold: times as typed, so a half-typed number is never rewritten under the cursor. */
export type CutForm = { start: string; end: string; fill: boolean; coverAt: string; title: string; logo: boolean };

/** The form for a video nobody has cut yet: the whole of it, kept whole on a black ground. */
export const plainCut: CutForm = { start: "0", end: "", fill: false, coverAt: "", title: "", logo: false };

const typed = (n: number | null) => (n == null ? "" : String(n));

export const formOf = (cut: SocialVideoCut | null | undefined): CutForm =>
    cut ? { start: typed(cut.start), end: typed(cut.end), fill: cut.fill, coverAt: typed(cut.coverAt), title: cut.title ?? "", logo: cut.logo } : plainCut;

/** A number typed in a box: null when it is empty, NaN when it isn't a number. */
export function numberOf(text: string): number | null {
    if (text.trim() === "") return null;
    const n = Number(text);
    return Number.isFinite(n) ? n : Number.NaN;
}

/** A moment of the player, to a tenth of a second (what the boxes step by). */
export const tenth = (seconds: number) => Math.round(seconds * 10) / 10;

/** The part kept as the form says it, in seconds; `end` is the video's own end while the box is empty. */
export function kept(form: CutForm, total: number): { start: number; end: number; length: number } {
    const start = numberOf(form.start) ?? Number.NaN;
    const end = numberOf(form.end) ?? total;
    return { start, end, length: end - start };
}

/** The request the form makes: the same six fields every time, null for what is empty. */
export function bodyOfCut(form: CutForm): SocialVideoCutBody {
    return {
        start: numberOf(form.start) ?? 0,
        end: numberOf(form.end),
        fill: form.fill,
        coverAt: numberOf(form.coverAt),
        title: form.title.trim() || null,
        logo: form.logo,
    };
}

/** What a place takes of a video, as information beside the cut's length: a story's longest, a reel's longest. */
export function takenBy(targets: Pick<SocialPostTarget, "platform" | "placement">[], limits: SocialPostLimits): { where: string; seconds: number }[] {
    const rows: { where: string; seconds: number }[] = [];
    for (const t of targets) {
        const where = whereOf(t.platform, t.placement);
        if (rows.some((r) => r.where === where)) continue;
        if (t.placement === "story") rows.push({ where, seconds: limits.storySeconds });
        else if (t.placement === "reel") rows.push({ where, seconds: t.platform === "facebook" ? limits.facebookReelSeconds : limits.instagramReelSeconds });
    }
    return rows;
}
