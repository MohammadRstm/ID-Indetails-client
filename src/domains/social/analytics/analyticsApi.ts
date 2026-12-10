import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toApiError } from "@/api/errors";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type SocialAnalytics = Schemas["SocialAnalyticsResponse"];
export type AccountAnalytics = Schemas["SocialAccountAnalyticsResponse"];
export type PlatformTotals = Schemas["SocialPlatformTotalsResponse"];
export type PostFiguresRow = Schemas["SocialPostAnalyticsRowResponse"];
export type Figures = Schemas["SocialFiguresResponse"];
export type PostAnalytics = Schemas["SocialPostAnalyticsResponse"];
export type TargetAnalytics = Schemas["SocialTargetAnalyticsResponse"];
export type RefreshResult = Schemas["SocialAnalyticsRefreshResponse"];
export type MetricChecks = Schemas["SocialMetricChecksResponse"];
export type MetricCheck = Schemas["SocialMetricCheckResponse"];

const ANALYTICS = "/social/analytics";

/** How the posts and accounts did over a span of company days, from the figures Hourline read (social_analytics:view). */
export function useSocialAnalytics(range: { from: string; to: string }) {
    return useQuery({
        queryKey: keys.social.analytics.span(range.from, range.to),
        queryFn: async () => (await http.get<SocialAnalytics>(ANALYTICS, { params: range })).data,
        placeholderData: keepPreviousData,
    });
}

/** One post's figures, for each place that went out (social_analytics:view). Nothing is asked while `enabled` is false. */
export function useSocialPostAnalytics(postId: number, enabled: boolean) {
    return useQuery({
        queryKey: keys.social.analytics.post(postId),
        queryFn: async () => (await http.get<PostAnalytics>(`${ANALYTICS}/posts/${postId}`)).data,
        enabled,
    });
}

/** Reads the figures from the platforms now (social_analytics:view). Every figure on screen is asked for again. */
export function useRefreshSocialAnalytics() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => (await http.post<RefreshResult>(`${ANALYTICS}/refresh`)).data,
        onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.social.analytics.all }),
    });
}

/** The figures were read in the last five minutes, and the platforms' own don't move faster. */
export const figuresJustRead = (error: unknown) => toApiError(error).code === "social_figures_just_read";

/** Which figures the platforms give Hourline, as of the last check (social_analytics:view). Nothing is asked while `enabled` is false. */
export function useSocialMetricChecks(enabled: boolean) {
    return useQuery({
        queryKey: keys.social.analytics.metricChecks,
        queryFn: async () => (await http.get<MetricChecks>(`${ANALYTICS}/metric-checks`)).data,
        enabled,
    });
}

/** Asks the platforms for one of each figure now (social:publish); what they did replaces what the page shows. */
export function useRunSocialMetricChecks() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => (await http.post<MetricChecks>(`${ANALYTICS}/metric-checks/run`)).data,
        onSuccess: (checked) => queryClient.setQueryData(keys.social.analytics.metricChecks, checked),
    });
}
