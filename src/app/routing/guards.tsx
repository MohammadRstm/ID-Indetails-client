import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation, useParams, type Location } from "react-router";
import { usePermissions } from "@/app/permissions/usePermissions";
import { useSession } from "@/app/session/useSession";
import NotAuthorized from "@/app/pages/NotAuthorized";
import BootScreen from "@/app/pages/BootScreen";
import { DomainContext, useDomain } from "./domainContext";
import { homePath, leadsHome, socialHome, talentHome, websiteHome } from "./home";
import { pageFor, type CompanyRoute, type DomainRoute } from "./routeTable";

/** Signed in, or off to the sign-in page (coming back here afterwards). */
export function RequireSession() {
    const { status } = useSession();
    const location = useLocation();
    if (status === "loading") return <BootScreen />;
    if (status === "signedOut") return <Navigate to="/login" replace state={{ from: location }} />;
    return <Outlet />;
}

/** A person with a temporary password chooses their own before anything else (the API refuses the rest). */
export function RequirePasswordChanged() {
    const { user } = useSession();
    if (user?.mustChangePassword) return <Navigate to="/change-password" replace />;
    return <Outlet />;
}

/** Pages for signed-out visitors only; someone signed in goes to the page they were sent here from, else home. */
export function PublicOnly({ children }: { children: ReactNode }) {
    const { status, user } = useSession();
    const from = (useLocation().state as { from?: Location } | null)?.from;
    if (status === "loading") return <BootScreen />;
    if (status === "signedIn" && user) return from ? <Navigate to={from} replace /> : <HomeRedirect />;
    return <>{children}</>;
}

export function HomeRedirect() {
    const permissions = usePermissions();
    return <Navigate to={homePath(permissions)} replace />;
}

/** The domain in the URL must be one the person may enter; otherwise they go home. */
export function DomainGuard() {
    const { domain } = useParams();
    const permissions = usePermissions();
    if (!permissions.canSeeDomain(domain)) return <HomeRedirect />;
    return (
        <DomainContext value={domain}>
            <Outlet />
        </DomainContext>
    );
}

/** The Website area, for whoever may enter it (website staff, super admins, anyone given a website permission). */
export function WebsiteGuard() {
    const permissions = usePermissions();
    if (!permissions.hasWebsiteArea) return <HomeRedirect />;
    return <Outlet />;
}

/** /website on its own: the area's first page. */
export function WebsiteHome() {
    return <Navigate to={websiteHome(usePermissions())} replace />;
}

/** The Social media area, for whoever may enter it (its staff, super admins, anyone given a social media permission). */
export function SocialGuard() {
    const permissions = usePermissions();
    if (!permissions.hasSocialArea) return <HomeRedirect />;
    return <Outlet />;
}

/** /social on its own: the area's first page. */
export function SocialHome() {
    return <Navigate to={socialHome(usePermissions())} replace />;
}

/** The Lead Search area, for whoever may enter it (super admins, anyone given a lead search permission). */
export function LeadsGuard() {
    const permissions = usePermissions();
    if (!permissions.hasLeadsArea) return <HomeRedirect />;
    return <Outlet />;
}

/** /leads on its own: the area's first page. */
export function LeadsHome() {
    return <Navigate to={leadsHome(usePermissions())} replace />;
}

/** The Talent area, for whoever may enter it (its staff, super admins, anyone given a talent permission). */
export function TalentGuard() {
    const permissions = usePermissions();
    if (!permissions.hasTalentArea) return <HomeRedirect />;
    return <Outlet />;
}

/** /talent on its own: the area's first page. */
export function TalentHome() {
    return <Navigate to={talentHome(usePermissions())} replace />;
}

/**
 * One route of a domain: the page the person gets (see pageFor), if they may open it. A route with no page for
 * them sends them home (as the prototype does); one they lack the permission for says so.
 */
export function DomainPage({ route }: { route: DomainRoute }) {
    const permissions = usePermissions();
    const domain = useDomain();
    const page = pageFor(route, permissions);
    if (!page) return <HomeRedirect />;
    if (!page.access({ p: permissions, domain })) return <NotAuthorized />;
    return <>{page.element}</>;
}

export function CompanyPage({ route }: { route: CompanyRoute }) {
    const permissions = usePermissions();
    if (!route.access(permissions)) return <NotAuthorized />;
    return <>{route.element}</>;
}
