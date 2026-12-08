import { companyTimeToUtc, dayKey, fmtDateY, fmtTime, minutesOfDay } from "@/shared/format/time";
import type { IconName } from "@/shared/icons/icons";
import type { Placement, Platform, PostStatus, SocialPost, SocialPostBody, SocialPostMedia, TargetStatus } from "./postsApi";

/** What a list is narrowed to by platform: one of them, or neither. */
export type PlatformFilter = Platform | "all";

export const PLATFORM_NAME: Record<Platform, string> = { facebook: "Facebook", instagram: "Instagram" };
export const PLACEMENT_WORD: Record<Placement, string> = { feed: "post", story: "story", reel: "reel" };

/** The places a composer offers to post to, per account. */
export const PLACEMENT_LABEL: Record<Placement, string> = { feed: "Post", story: "Story", reel: "Reel" };

/** "Instagram story", "Facebook post": how a place is named. */
export const whereOf = (platform: Platform, placement: Placement) => `${PLATFORM_NAME[platform]} ${PLACEMENT_WORD[placement]}`;

type Mark = { label: string; badge: string; icon: IconName };

/** How a post stands, in words with an icon, so the state never rests on colour alone. */
export const POST_STATUS: Record<PostStatus, Mark> = {
    draft: { label: "Draft", badge: "badge", icon: "edit" },
    awaiting_approval: { label: "Awaiting approval", badge: "badge badge-new", icon: "clock" },
    scheduled: { label: "Scheduled", badge: "badge badge-new", icon: "calendar" },
    publishing: { label: "Going out", badge: "badge badge-hold", icon: "refresh" },
    published: { label: "Published", badge: "badge badge-active", icon: "checkCircle" },
    partly_published: { label: "Partly published", badge: "badge badge-hold", icon: "alert" },
    failed: { label: "Failed", badge: "badge badge-removed", icon: "alert" },
};

/** How one place of a post stands. */
export const TARGET_STATUS: Record<TargetStatus, Mark> = {
    pending: { label: "Waiting", badge: "badge", icon: "clock" },
    publishing: { label: "Going out", badge: "badge badge-hold", icon: "refresh" },
    published: { label: "Published", badge: "badge badge-active", icon: "checkCircle" },
    failed: { label: "Failed", badge: "badge badge-removed", icon: "alert" },
    unknown: { label: "Not sure", badge: "badge badge-hold", icon: "help" },
    missed: { label: "Missed", badge: "badge badge-removed", icon: "clock" },
};

/*
 * A typing aid: the counts shown under a preview as the text is written. The API's checks, which run on every save and
 * on publishing, are the authority; these patterns follow its own (a hashtag is "#word", a mention "@name").
 */
export const hashtagsIn = (text: string) => text.match(/(?<![\w&])#[\p{L}\p{N}_]+/gu)?.length ?? 0;
export const mentionsIn = (text: string) => text.match(/(?<![\w.])@[A-Za-z0-9_.]+/g)?.length ?? 0;

/** The text a place carries: its own, or the post's. */
export const captionOf = (post: string, own: string | null | undefined) => (own?.trim() ? own.trim() : post.trim());

/** A feed picture's shape when its fitted size isn't known yet: its own, kept between Instagram's tallest and widest (4:5 and 1.91:1). */
export const feedShape = (width: number | null, height: number | null) =>
    width && height ? Math.min(1.91, Math.max(4 / 5, width / height)) : 1;

export const STORY_SHAPE = 9 / 16;

/** A picture or a video of the post being written. A video has no description. */
export type DraftPicture = {
    assetId: number;
    name: string;
    kind: SocialPostMedia["kind"];
    /** A video's length in seconds; null for a picture. */
    durationSeconds: number | null;
    width: number | null;
    height: number | null;
    thumbnailUrl: string | null;
    altText: string;
};

/** One place the post goes. `own` says it carries its own text rather than the post's. */
export type DraftTarget = { accountId: number; placement: Placement; own: boolean; caption: string };

/** What is on the form: everything the API's whole-post save takes. */
export type Draft = { caption: string; pillar: string; pictures: DraftPicture[]; targets: DraftTarget[] };

export const emptyDraft: Draft = { caption: "", pillar: "", pictures: [], targets: [] };

export function draftOf(post: SocialPost): Draft {
    return {
        caption: post.caption,
        pillar: post.pillar ?? "",
        pictures: post.media.map((m) => ({
            assetId: m.assetId, name: m.name, kind: m.kind, durationSeconds: m.durationSeconds, width: m.width, height: m.height, thumbnailUrl: m.thumbnailUrl, altText: m.altText ?? "",
        })),
        targets: post.targets.map((t) => ({ accountId: t.accountId, placement: t.placement, own: !!t.caption?.trim(), caption: t.caption ?? "" })),
    };
}

/** The request for a draft: places sorted, so the same choices always make the same body. */
export function bodyOf(draft: Draft): SocialPostBody {
    return {
        caption: draft.caption,
        pillar: draft.pillar.trim() || null,
        media: draft.pictures.map((p) => ({ assetId: p.assetId, altText: p.kind === "video" ? null : p.altText.trim() || null })),
        targets: [...draft.targets]
            .sort((a, b) => a.accountId - b.accountId || a.placement.localeCompare(b.placement))
            .map((t) => ({ accountId: t.accountId, placement: t.placement, caption: t.own && t.caption.trim() ? t.caption : null })),
    };
}

export const sameDraft = (a: Draft, b: Draft) => JSON.stringify(bodyOf(a)) === JSON.stringify(bodyOf(b));

/** Whether a picture of the post is a video. */
export const isVideo = (picture: Pick<DraftPicture, "kind">) => picture.kind === "video";

/** The fitted shape the API gave a saved picture, by its library item. */
export const savedPicture = (post: SocialPost | undefined, assetId: number): SocialPostMedia | undefined => post?.media.find((m) => m.assetId === assetId);

/** "Dec 10, 2026, 9:00 AM": a time as the posts show it, in the company's time zone. */
export const whenText = (instant: string) => `${fmtDateY(instant)}, ${fmtTime(instant)}`;

/** The day and time of day (minutes after midnight) of an instant, in company time: what the date and time fields hold. */
export const whenOf = (instant: string) => ({ day: dayKey(instant), minutes: minutesOfDay(instant) });

/** The instant (ISO, UTC) of a company-time day and time of day: the same conversion the meetings use. */
export const instantOf = (day: string, minutes: number) => companyTimeToUtc(day, minutes).toISOString();

/** Minutes after midnight of a calendar item's `HH:mm` (already company time, so no zone is worked out). */
export const minutesOfTime = (time: string) => {
    const [h, m] = time.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
};

/** Where a post stands, in words: who sent it, who approved it, and the time asked for or set. Null when there is nothing to add to its status. */
export function statusLineOf(post: SocialPost): string | null {
    const asked = post.scheduledAt ? whenText(post.scheduledAt) : null;
    if (post.status === "awaiting_approval") {
        return ["Awaiting approval", post.submittedBy && `sent by ${post.submittedBy.name}`, asked && `asked for ${asked}`].filter(Boolean).join(" · ");
    }
    if (post.status === "scheduled" && asked && post.scheduledWithNotice) {
        return [`Scheduled for ${asked} through Proton`, post.submittedBy && `asked by ${post.submittedBy.name}`, "waiting for approval: it goes out only once someone who publishes approves it"].filter(Boolean).join(" · ");
    }
    if (post.status === "scheduled" && asked) {
        return [`Scheduled for ${asked}`, post.approvedBy && `approved by ${post.approvedBy.name}`].filter(Boolean).join(" · ");
    }
    if (post.status === "draft" && asked) return `Time asked for: ${asked}`;
    return null;
}

/** Whether a text already ends with the closing line. */
export const endsWithClosingLine = (text: string, line: string) => text.trimEnd().endsWith(line.trim());

/** The text with the closing line on a paragraph of its own after it. */
export const withClosingLine = (text: string, line: string) => (text.trim() ? `${text.trimEnd()}\n\n${line.trim()}` : line.trim());
