import { inService, notYet, type AreaTargets } from "./kit";

/** The Social media area's windows and records: a post, a campaign, an ad, a lead, an enquiry, a library item. */
export const SOCIAL_TARGETS = {
    surfaces: {
        new_social_campaign: notYet,
        edit_social_campaign: notYet,
        plan_social_posts: notYet,
        boost_social_post: notYet,
        social_ad_caps: notYet,
        social_tagged_links: notYet,
        social_consent_letter: notYet,
        bring_website_pictures: notYet,
        add_project_pictures: notYet,
        make_social_media: notYet,
        invite_social_staff: notYet,
    },
    records: {
        // one post, campaign or ad has its own page, behind the area's own access
        social_post: (a) => inService(a.p, "social", `posts/${a.id}`),
        social_campaign: (a) => inService(a.p, "social", `campaigns/${a.id}`),
        social_ad: (a) => inService(a.p, "social", `ads/${a.id}`),
        social_lead: notYet,
        social_enquiry: notYet,
        social_library_item: notYet,
    },
} satisfies AreaTargets;
