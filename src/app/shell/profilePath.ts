import { P } from "@/app/permissions/codes";
import type { Permissions } from "@/app/permissions/permissions";
import type { ShellArea } from "./useArea";

/**
 * Where the signed-in person's own profile is: in the website, social media, Lead Search or talent area while there, a super admin's in the company area, an
 * admin's among the people they manage, an employee's in their business. None for an admin who can't see profiles.
 */
export function myProfilePath(p: Permissions, area: ShellArea, userId: number): string | null {
    if (area.kind === "website") return "/website/profile";
    if (area.kind === "social") return "/social/profile";
    if (area.kind === "leads") return "/leads/profile";
    if (area.kind === "talent") return "/talent/profile";
    if (area.kind === "company" || p.isSuperAdmin) return "/company/profile";
    if (!p.isAdmin) return `/${area.domain}/profile`;
    return p.has(P.EMPLOYEE_VIEW) ? `/${area.domain}/people/${userId}` : null;
}

/** Where the signed-in person's own salary advances are: in the area they are in, a super admin's in the company area. */
export function myAdvancesPath(p: Permissions, area: ShellArea): string {
    if (area.kind === "website") return "/website/advances";
    if (area.kind === "social") return "/social/advances";
    if (area.kind === "leads") return "/leads/advances";
    if (area.kind === "talent") return "/talent/advances";
    if (area.kind === "company" || p.isSuperAdmin) return "/company/advances";
    return `/${area.domain}/advances`;
}
