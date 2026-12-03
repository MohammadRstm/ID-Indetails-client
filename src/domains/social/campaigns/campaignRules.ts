import { plural } from "@/shared/format/labels";
import type { SocialCampaignSummary } from "./campaignsApi";

/** What a campaign is about: its website project, otherwise its project, otherwise nothing in particular. */
export const aboutOf = (c: { websiteProject: { title: string } | null; project: { title: string } | null }) => c.websiteProject?.title ?? c.project?.title ?? null;

/** A campaign's posts counted in words: "4 posts · 2 drafts · 1 waiting · 1 out". */
export function countsText(c: Pick<SocialCampaignSummary, "posts" | "drafts" | "waiting" | "out">): string {
    if (c.posts === 0) return "No posts yet";
    return [plural(c.posts, "post"), c.drafts > 0 && plural(c.drafts, "draft"), c.waiting > 0 && `${c.waiting} waiting`, c.out > 0 && `${c.out} out`]
        .filter(Boolean).join(" · ");
}
