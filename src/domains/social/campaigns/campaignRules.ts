import { plural } from "@/shared/format/labels";
import type { SocialCampaignSummary } from "./campaignsApi";

/** What a campaign is about: its website project, otherwise its project, otherwise nothing in particular. */
export const aboutOf = (c: { websiteProject: { title: string } | null; project: { title: string } | null }) => c.websiteProject?.title ?? c.project?.title ?? null;

/** A website project's picture: a public file, served without signing in. */
export const campaignPictureUrl = (fileId: number) => `/api/public/website/files/${fileId}?size=480`;

export type CampaignFilter = "all" | "waiting" | "drafts" | "proton";

/** Whether a campaign matches a search over its name, brief and project's title, and one of the page's chips. */
export function campaignMatches(c: SocialCampaignSummary, search: string, filter: CampaignFilter): boolean {
    if (filter === "waiting" && c.waiting <= 0) return false;
    if (filter === "drafts" && c.drafts <= 0) return false;
    if (filter === "proton" && !c.byProton) return false;
    const words = search.trim().toLowerCase();
    if (!words) return true;
    return [c.name, c.brief ?? "", aboutOf(c) ?? ""].join(" ").toLowerCase().includes(words);
}

/** A campaign's posts counted in words: "4 posts · 2 drafts · 1 waiting · 1 out". */
export function countsText(c: Pick<SocialCampaignSummary, "posts" | "drafts" | "waiting" | "out">): string {
    if (c.posts === 0) return "No posts yet";
    return [plural(c.posts, "post"), c.drafts > 0 && plural(c.drafts, "draft"), c.waiting > 0 && `${c.waiting} waiting`, c.out > 0 && `${c.out} out`]
        .filter(Boolean).join(" · ");
}
