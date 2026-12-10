import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { toApiError } from "@/api/errors";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Schemas } from "@/api/types";
import { money } from "@/shared/format/money";
import { fmtNumber } from "@/shared/format/time";
import type { IconName } from "@/shared/icons/icons";

export type SocialAds = Schemas["SocialAdsResponse"];
export type AdRow = Schemas["SocialAdRowResponse"];
export type AdTotals = Schemas["SocialAdTotalsResponse"];
export type AdCaps = Schemas["SocialAdCapsResponse"];
export type AdDetail = Schemas["SocialAdResponse"];
export type AdDay = Schemas["SocialAdDayResponse"];
export type AdAudience = Schemas["SocialAdAudience"];
export type AdPlace = Schemas["SocialAdPlace"];
export type AdInterest = Schemas["SocialAdInterest"];
export type AdGoal = Schemas["SocialAdGoal"];
export type AdStatus = Schemas["SocialAdStatus"];
export type AdChat = Schemas["SocialAdChat"];
export type BoostBody = Schemas["BoostSocialPostRequest"];
export type TargetingOption = Schemas["SocialAdTargetingOptionResponse"];
export type LeadForm = Schemas["SocialLeadFormResponse"];
export type AdsRefreshResult = Schemas["SocialAdsRefreshResponse"];
export type BoostSuggestions = Schemas["SocialBoostSuggestionsResponse"];
export type BoostSuggestion = Schemas["SocialBoostSuggestionResponse"];
export type MarkType = Schemas["SocialMarkTypeResponse"];

const ADS = "/social/ads";

export type AdsParams = { from?: string; to?: string; goal?: AdGoal; status?: AdStatus; search?: string; postId?: number };

/** A period's ad spend and results with every campaign and the caps (social_ads:manage). Empty filters are left out. */
export function useSocialAds(params: AdsParams, enabled = true) {
    const asked = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")) as AdsParams;
    return useQuery({
        queryKey: keys.social.ads.list(asked),
        queryFn: async () => (await http.get<SocialAds>(ADS, { params: asked })).data,
        placeholderData: keepPreviousData,
        enabled,
    });
}

/** One campaign: its audience and its days since it started. */
export function useSocialAd(id: number | null) {
    return useQuery({
        queryKey: keys.social.ads.one(id ?? 0),
        queryFn: async () => (await http.get<AdDetail>(`${ADS}/${id}`)).data,
        enabled: id != null,
    });
}

/** The posts most worth boosting, by the company's mark, with the mark itself and what couldn't be counted. A suggestion only. */
export function useBoostSuggestions() {
    return useQuery({
        queryKey: keys.social.ads.suggestions,
        queryFn: async () => (await http.get<BoostSuggestions>(`${ADS}/suggestions`)).data,
    });
}

/** Reads the ad account now. The API refuses within five minutes of the last reading. */
export function useRefreshAds() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async () => (await http.post<AdsRefreshResult>(`${ADS}/refresh`)).data,
        onSuccess: () => { void invalidate(keys.social.ads.all); },
    });
}

/** Boosts a published place of a post. A refused Meta step still answers 200, with the campaign `failed` and Meta's reason. */
export function useBoost() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: BoostBody) => (await http.post<AdDetail>(`${ADS}/boosts`, body)).data,
        onSuccess: () => { void invalidate(keys.social.ads.all); },
    });
}

export type AdAction = "pause" | "resume" | "stop" | "retry";

/** Pauses, starts again, stops (for good) or tries again a campaign. */
export function useAdAction(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (action: AdAction) => (await http.post<AdDetail>(`${ADS}/${id}/${action}`)).data,
        onSuccess: () => { void invalidate(keys.social.ads.all); },
    });
}

/** Sets what one boost and one month may plan to spend; null for no cap. */
export function useSaveAdCaps() {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: Schemas["UpdateSocialAdCapsRequest"]) => (await http.put<AdCaps>(`${ADS}/caps`, body)).data,
        onSuccess: () => { void invalidate(keys.social.ads.all); },
    });
}

/** Meta's countries and cities, or interests, matching what was typed. Nothing is asked for under two letters. */
export function useTargeting(kind: "place" | "interest", q: string) {
    const words = q.trim();
    return useQuery({
        queryKey: keys.social.ads.targeting(kind, words),
        queryFn: async () => (await http.get<TargetingOption[]>(`${ADS}/targeting`, { params: { kind, q: words } })).data,
        enabled: words.length >= 2,
        staleTime: 5 * 60_000,
    });
}

/** The Page's instant forms, for a Leads boost. */
export function useLeadForms(enabled: boolean) {
    return useQuery({
        queryKey: keys.social.ads.leadForms,
        queryFn: async () => (await http.get<LeadForm[]>(`${ADS}/lead-forms`)).data,
        enabled,
    });
}

/** The ad account isn't set on the server, so nothing can be asked of Meta. */
export const adsNotConfigured = (error: unknown) => toApiError(error).code === "social_ads_not_configured";

/** What a goal is called, and the result it counts. */
export const GOAL: Record<AdGoal, { label: string; result: string }> = {
    seen: { label: "Seen", result: "Reach" },
    messages: { label: "Messages", result: "Messages" },
    leads: { label: "Leads", result: "Leads" },
    other: { label: "Other", result: "Clicks" },
};

export const AD_STATUS: Record<AdStatus, { label: string; badge: string; icon: IconName }> = {
    setting_up: { label: "Setting up", badge: "badge", icon: "clock" },
    in_review: { label: "In review", badge: "badge badge-new", icon: "clock" },
    active: { label: "Active", badge: "badge badge-active", icon: "play" },
    paused: { label: "Paused", badge: "badge badge-hold", icon: "pause" },
    finished: { label: "Finished", badge: "badge", icon: "checkCircle" },
    stopped: { label: "Stopped", badge: "badge", icon: "stop" },
    rejected: { label: "Rejected", badge: "badge badge-removed", icon: "alert" },
    failed: { label: "Failed", badge: "badge badge-removed", icon: "alert" },
};

/** A campaign's result for its goal: reach for Seen, messages, leads, or clicks for one made for something else. */
export function resultOf(row: Pick<AdRow, "goal" | "reach" | "messages" | "leads" | "clicks">): number {
    return row.goal === "seen" ? row.reach : row.goal === "messages" ? row.messages : row.goal === "leads" ? row.leads : row.clicks;
}

/** An amount in the ad account's currency, to the cent: $12.50, or 12.50 EUR for a currency the app has no sign for. */
export function fmtAdMoney(amount: number | null | undefined, currency: string | null | undefined): string {
    if (amount == null) return "–";
    const c = currency ?? "USD";
    if (c === "USD" || c === "LBP") return money.exact(amount, c, { cents: true, twoDecimals: true });
    return `${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c}`;
}

/** A count Meta gave, or a dash when it gave none for that day. */
export const fmtCount = (value: number | null | undefined) => (value == null ? "–" : fmtNumber(value));

export const MIN_AGE = 18;
export const MAX_AGE = 65;
export const MIN_RADIUS_KM = 1;
export const MAX_RADIUS_KM = 80;
/** Meta's housing category: every age, no interests, and cities of at least 15 km. */
export const HOUSING_MIN_RADIUS_KM = 15;

/** The places of a post that can be boosted: a Facebook or Instagram post or reel that went out, never a story. */
export const boostable = <T extends { status: string; placement: string }>(targets: T[]) =>
    targets.filter((t) => t.status === "published" && t.placement !== "story");

/** The most a boost plans to spend, as the API counts it against the caps: its total, or its daily budget times its days. */
export const spendsUpTo = (budget: number, perDay: boolean, days: number) => (perDay ? budget * days : budget);
