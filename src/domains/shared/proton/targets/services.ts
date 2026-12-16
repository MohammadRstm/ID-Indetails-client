import { notYet, type AreaTargets } from "./kit";

/** The Website, Talent and Lead Search areas' windows and records. */
export const SERVICES_TARGETS = {
    surfaces: {
        new_website_service: notYet,
        new_website_location: notYet,
        new_website_social_link: notYet,
        new_talent_job: notYet,
        edit_talent_job: notYet,
        add_talent_applicant: notYet,
        invite_talent_staff: notYet,
        start_lead_search: notYet,
        lead_deeper_look: notYet,
        edit_lead_profile: notYet,
        new_lead_search_objective: notYet,
    },
    records: {
        website_service: notYet,
        website_location: notYet,
        website_social_link: notYet,
        talent_job: notYet,
        lead_search_lead: notYet,
        lead_search_run: notYet,
        lead_search_objective: notYet,
    },
} satisfies AreaTargets;
