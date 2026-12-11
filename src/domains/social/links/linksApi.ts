import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type TaggedLinks = Schemas["SocialTaggedLinksResponse"];
export type TaggedLink = Schemas["SocialTaggedLinkResponse"];

/**
 * The links to one page of the company's website, tagged by the API for each platform, ordinary and paid
 * (any social media permission). No campaign means the link for an account's bio; no path means the home page.
 */
export function useTaggedLinks(campaignId: number | null, path: string) {
    return useQuery({
        queryKey: keys.social.links(campaignId, path),
        queryFn: async () => (await http.get<TaggedLinks>("/social/links", {
            params: { ...(campaignId != null ? { campaignId } : {}), ...(path ? { path } : {}) },
        })).data,
        placeholderData: keepPreviousData,
        retry: false,
    });
}
