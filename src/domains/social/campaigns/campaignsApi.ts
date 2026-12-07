import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";
import type { SocialPost } from "../posts/postsApi";

export type SocialCampaigns = Schemas["SocialCampaignsResponse"];
export type SocialCampaignSummary = Schemas["SocialCampaignSummaryResponse"];
export type SocialCampaign = Schemas["SocialCampaignResponse"];
export type CampaignBody = Schemas["SocialCampaignRequest"];
export type SocialIdeas = Schemas["SocialIdeasResponse"];
export type SocialWithdrawn = Schemas["SocialWithdrawnResponse"];

export const CAMPAIGNS = "/social/campaigns";

/** The longest a campaign's name and brief may be (the API's limits), so the form can say so while it is typed. */
export const CAMPAIGN_LIMITS = { name: 150, brief: 4000 };

/** The newest campaigns, each with its posts counted (any social media permission). */
export function useCampaigns() {
    return useQuery({
        queryKey: keys.social.campaigns.list,
        queryFn: async () => (await http.get<SocialCampaigns>(CAMPAIGNS)).data,
    });
}

/** One campaign with its posts in the order they go out (any social media permission). */
export function useCampaign(id: number | null) {
    return useQuery({
        queryKey: keys.social.campaigns.one(id ?? 0),
        queryFn: async () => (await http.get<SocialCampaign>(`${CAMPAIGNS}/${id}`)).data,
        enabled: id != null,
    });
}

/** What could be posted about, and the holidays coming up (any social media permission). */
export function useIdeas() {
    return useQuery({
        queryKey: keys.social.ideas,
        queryFn: async () => (await http.get<SocialIdeas>("/social/ideas")).data,
    });
}

/** What changes when a campaign does: the campaigns, the ideas (a project with a campaign is no longer one), and the posts that name it. */
function useChanged() {
    const queryClient = useQueryClient();
    return () => {
        void queryClient.invalidateQueries({ queryKey: keys.social.campaigns.all });
        void queryClient.invalidateQueries({ queryKey: keys.social.ideas });
        void queryClient.invalidateQueries({ queryKey: keys.social.posts.all });
    };
}

/** Starts a campaign (social:manage), or saves a whole one again when it has an id. */
export function useSaveCampaign(id: number | null) {
    const changed = useChanged();
    return useMutation({
        mutationFn: async (body: CampaignBody) => (id == null ? await http.post<SocialCampaign>(CAMPAIGNS, body) : await http.put<SocialCampaign>(`${CAMPAIGNS}/${id}`, body)).data,
        onSuccess: changed,
    });
}

/** Removes a campaign (social:manage). Its posts stay, as posts of no campaign. */
export function useDeleteCampaign(id: number) {
    const changed = useChanged();
    return useMutation({
        mutationFn: async () => { await http.delete(`${CAMPAIGNS}/${id}`); },
        onSuccess: changed,
    });
}

/** Moves every scheduled post of a campaign back to drafts (social:manage). The API answers how many it moved. */
export function useWithdrawCampaignPosts(id: number) {
    const queryClient = useQueryClient();
    const changed = useChanged();
    return useMutation({
        mutationFn: async () => (await http.post<SocialWithdrawn>(`${CAMPAIGNS}/${id}/withdraw`)).data,
        onSuccess: () => {
            changed();
            void queryClient.invalidateQueries({ queryKey: keys.social.calendar.all });
        },
    });
}

/** Puts a saved post in a campaign, or takes it out with null (social:manage). The API answers with the post. */
export function useSetPostCampaign(postId: number) {
    const queryClient = useQueryClient();
    const changed = useChanged();
    return useMutation({
        mutationFn: async (campaignId: number | null) => (await http.put<SocialPost>(`/social/posts/${postId}/campaign`, { campaignId })).data,
        onSuccess: (post) => {
            queryClient.setQueryData(keys.social.posts.one(post.id), post);
            changed();
        },
    });
}
