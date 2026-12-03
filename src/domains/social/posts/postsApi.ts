import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type SocialPosts = Schemas["SocialPostsResponse"];
export type SocialPostSummary = Schemas["SocialPostSummaryResponse"];
export type SocialPost = Schemas["SocialPostResponse"];
export type SocialPostMedia = Schemas["SocialPostMediaResponse"];
export type SocialPostTarget = Schemas["SocialPostTargetResponse"];
export type SocialPostOptions = Schemas["SocialPostOptionsResponse"];
export type SocialPostAccount = Schemas["SocialPostAccountResponse"];
export type SocialPostLimits = Schemas["SocialPostLimitsResponse"];
export type SocialPostBody = Schemas["SocialPostRequest"];
export type PostStatus = Schemas["SocialPostStatus"];
export type TargetStatus = Schemas["SocialTargetStatus"];
export type Placement = Schemas["SocialPlacement"];
export type Platform = Schemas["SocialPlatform"];

export const POSTS = "/social/posts";

/** Posts on a page of the list (the API's default). */
export const POSTS_PAGE_SIZE = 30;

/** Waits in milliseconds, so a test can shorten them: how often a post is asked again while it is waiting or going out. */
export const POSTS_MS = { poll: 3000 };

/** A post that is on its way: its places are being sent, so its page asks again until it settles. */
export const isGoingOut = (status: PostStatus) => status === "scheduled" || status === "publishing";

type ListParams = { status?: PostStatus; page: number; pageSize: number };

/** A page of posts (any social media permission), the most recently changed first, narrowed to one status or not. */
export function usePosts(status: PostStatus | "all", page: number) {
    const params: ListParams = { ...(status === "all" ? {} : { status }), page, pageSize: POSTS_PAGE_SIZE };
    return useQuery({
        queryKey: keys.social.posts.list(params),
        queryFn: async () => (await http.get<SocialPosts>(POSTS, { params })).data,
        placeholderData: keepPreviousData,
    });
}

/** What the composer offers (any social media permission). */
export function usePostOptions() {
    return useQuery({
        queryKey: keys.social.posts.options,
        queryFn: async () => (await http.get<SocialPostOptions>(`${POSTS}/options`)).data,
    });
}

/** One post in full. While it is scheduled or going out it is asked again every few seconds, until it settles. */
export function usePost(id: number | null) {
    return useQuery({
        queryKey: keys.social.posts.one(id ?? 0),
        queryFn: async () => (await http.get<SocialPost>(`${POSTS}/${id}`)).data,
        enabled: id != null,
        refetchInterval: (q) => (q.state.data && isGoingOut(q.state.data.status) ? POSTS_MS.poll : false),
    });
}

/** What changes when a post does: the post, the lists, the kinds of content in use, and which pictures the library says are in a post. */
function changed(queryClient: QueryClient, post?: SocialPost) {
    if (post) queryClient.setQueryData(keys.social.posts.one(post.id), post);
    void queryClient.invalidateQueries({ queryKey: keys.social.posts.lists });
    void queryClient.invalidateQueries({ queryKey: keys.social.posts.options });
    void queryClient.invalidateQueries({ queryKey: keys.social.assets.lists });
}

/** Saves a post (social:manage): a new one when it has no id yet, otherwise the whole post again. The API answers with what it holds. */
export function useSavePost(id: number | null) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: SocialPostBody) => (id == null ? await http.post<SocialPost>(POSTS, body) : await http.put<SocialPost>(`${POSTS}/${id}`, body)).data,
        onSuccess: (post) => changed(queryClient, post),
    });
}

/** Removes a draft or a failed post (social:manage). */
export function useDeletePost(id: number) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => { await http.delete(`${POSTS}/${id}`); },
        onSuccess: () => changed(queryClient),
    });
}

/** Sends a post out now (social:publish). */
export function usePublishPost(id: number) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => (await http.post<SocialPost>(`${POSTS}/${id}/publish`)).data,
        onSuccess: (post) => changed(queryClient, post),
    });
}

/** Sends the places that failed again (social:publish); the ones that are out are left alone. */
export function useRetryPost(id: number) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => (await http.post<SocialPost>(`${POSTS}/${id}/retry`)).data,
        onSuccess: (post) => changed(queryClient, post),
    });
}

/** Says what became of a place nobody could tell had gone out (social:publish): it is on the platform, or it isn't. */
export function useResolveTarget(id: number) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ targetId, published }: { targetId: number; published: boolean }) =>
            (await http.post<SocialPost>(`${POSTS}/${id}/targets/${targetId}/resolve`, { published })).data,
        onSuccess: (post) => changed(queryClient, post),
    });
}
