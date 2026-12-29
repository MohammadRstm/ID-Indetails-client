import type { Domain, Permissions } from "@/app/permissions/permissions";
import type { IconName } from "@/shared/icons/icons";

export type Area = Domain | "website" | "social" | "leads" | "talent" | "company";

export const AREAS: Record<Area, { label: string; tagline: string; icon: IconName }> = {
    design: { label: "Design", tagline: "Design and engineering", icon: "palette" },
    execution: { label: "Execution", tagline: "Construction and site delivery", icon: "building" },
    website: { label: "Website", tagline: "Projects, services, locations and contact", icon: "browser" },
    social: { label: "Social media", tagline: "The company's posts and pages", icon: "megaphone" },
    leads: { label: "Lead Search", tagline: "Leads found on the web, with their sources", icon: "target" },
    talent: { label: "Talent", tagline: "Job openings and the people who apply", icon: "briefcase" },
    company: { label: "Company", tagline: "Both businesses together", icon: "chartTile" },
};

/** Where the person can go: their visible businesses, the website, social media, Lead Search, talent, and the company area when they hold a company permission. */
export function areasOf(permissions: Permissions): Area[] {
    const areas: Area[] = [...permissions.visibleDomains];
    if (permissions.hasWebsiteArea) areas.push("website");
    if (permissions.hasSocialArea) areas.push("social");
    if (permissions.hasLeadsArea) areas.push("leads");
    if (permissions.hasTalentArea) areas.push("talent");
    if (permissions.hasCompanyArea) areas.push("company");
    return areas;
}

/**
 * A hybrid employee who reaches the two businesses and nothing else: they start on Design's Home like any Design
 * employee, and go from one business to the other with one button instead of the launcher.
 */
export function switchesBusiness(permissions: Permissions): boolean {
    return permissions.isHybrid && areasOf(permissions).length === 2;
}

/** More than one area: they start on the launcher and have "Home" at the bottom of the sidebar. */
export function hasSeveralAreas(permissions: Permissions): boolean {
    return areasOf(permissions).length > 1 && !switchesBusiness(permissions);
}
