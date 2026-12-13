import type { MetricCheck } from "./analyticsApi";

/** What each of Meta's figure names means, in the words the page uses. An unknown name is spelled out from its own words. */
const NAMES: Record<string, string> = {
    // Instagram, the account and its posts
    reach: "People reached",
    views: "Views",
    accounts_engaged: "People who interacted",
    total_interactions: "Interactions",
    likes: "Likes",
    comments: "Comments",
    shares: "Shares",
    saves: "Saves",
    saved: "Saves",
    replies: "Replies",
    reposts: "Reposts",
    profile_links_taps: "Taps on the profile's links",
    follows_and_unfollows: "Follows and unfollows",
    follower_count: "Followers",
    online_followers: "When followers are online",
    follower_demographics: "Who the followers are",
    engaged_audience_demographics: "Who interacted",
    reached_audience_demographics: "Who was reached",
    profile_visits: "Profile visits",
    follows: "Follows it brought",
    profile_activity: "Actions on the profile",
    total_likes: "Likes, all copies",
    total_comments: "Comments, all copies",
    total_views: "Views, all copies",
    ig_reels_avg_watch_time: "Average watch time",
    ig_reels_video_view_total_time: "Total watch time",
    reels_skip_rate: "Skip rate",
    navigation: "Taps forward, back and away",
    link_clicks: "Link taps",
    // the Facebook Page and its posts
    page_total_media_view_unique: "People who saw the Page's posts",
    page_media_view: "Views of the Page's posts",
    page_post_engagements: "Interactions with posts",
    page_follows: "Followers",
    page_daily_follows_unique: "New followers",
    page_daily_unfollows_unique: "Unfollows",
    page_views_total: "Page visits",
    page_total_actions: "Taps on the Page's buttons",
    page_video_views: "Video views",
    page_video_view_time: "Video watch time",
    page_actions_post_reactions_total: "Reactions",
    page_follows_country: "Followers by country",
    page_follows_city: "Followers by city",
    post_total_media_view_unique: "People reached",
    post_media_view: "Views",
    post_clicks: "Clicks",
    post_clicks_by_type: "Clicks, by kind",
    post_reactions_by_type_total: "Reactions, by kind",
    // Facebook reels
    blue_reels_play_count: "Plays",
    fb_reels_total_plays: "Plays, with replays",
    fb_reels_replay_count: "Replays",
    post_impressions_unique: "People reached",
    post_video_avg_time_watched: "Average watch time",
    post_video_view_time: "Total watch time",
    post_video_followers: "Follows it brought",
    post_video_social_actions: "Interactions",
};

export function figureName(metric: string): string {
    const known = NAMES[metric];
    if (known) return known;
    const words = metric.replace(/_/g, " ").trim();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Meta's error codes, as the platform's reason a figure isn't given. */
const META_REASONS: { codes: number[]; reason: string }[] = [
    { codes: [10, 200, 270], reason: "Meta hasn't given the company's app permission to read these yet" },
    { codes: [190], reason: "the connection to the accounts has expired or was withdrawn" },
    { codes: [100], reason: "Meta doesn't offer these for this account" },
    { codes: [4, 17, 32, 613, 80001], reason: "Meta asked Hourline to slow down. Try again in an hour" },
];

/** Why a figure wasn't given, in plain words, with the platform's own words kept for whoever needs them. */
export function reasonOf(status: MetricCheck["status"], note: string | null): { reason: string; detail: string | null } {
    if (status === "empty") return { reason: "asked, but nothing has come back yet", detail: null };
    const code = note?.match(/Meta's code (\d+)/)?.[1] ?? note?.match(/\(#(\d+)\)/)?.[1];
    // Facebook sometimes says "API access blocked." with no code: the same missing permission
    const known = code ? META_REASONS.find((r) => r.codes.includes(Number(code)))
        : note && /access blocked/i.test(note) ? META_REASONS[0] : undefined;
    if (known) return { reason: known.reason, detail: note };
    return { reason: "the platform refused them", detail: note };
}
