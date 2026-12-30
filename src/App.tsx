import { QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useState } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { BrowserRouter, Outlet, Route, Routes } from "react-router";
import { createQueryClient } from "@/api/queryClient";
import BootScreen from "@/app/pages/BootScreen";
import CrashScreen from "@/app/pages/CrashScreen";
import NoAccess from "@/app/pages/NoAccess";
import NotFound from "@/app/pages/NotFound";
import {
    CompanyPage,
    DomainGuard,
    DomainPage,
    HomeRedirect,
    LeadsGuard,
    LeadsHome,
    PublicOnly,
    RequirePasswordChanged,
    RequireSession,
    SocialGuard,
    SocialHome,
    TalentGuard,
    TalentHome,
    WebsiteGuard,
    WebsiteHome,
} from "@/app/routing/guards";
import {
    AcceptInvitationPage,
    ChangePasswordPage,
    ConnectorChangePage,
    ConnectPage,
    ForgotPasswordPage,
    KitGallery,
    OpenLinkPage,
    PortalForgotPasswordPage,
    PortalHomePage,
    PortalInvitePage,
    PortalPreviewPage,
    PortalProjectPage,
    PortalResetPasswordPage,
    PortalRoot,
    PortalSignInPage,
    PushOpener,
    RequirePortalSession,
    ResetPasswordPage,
    SignInPage,
} from "@/app/routing/pages";
import { companyRoutes, domainRoutes, leadsRoutes, socialRoutes, talentRoutes, websiteRoutes } from "@/app/routing/routeTable";
import { SessionProvider } from "@/app/session/SessionProvider";
import LiveRoute from "@/app/live/LiveRoute";
import AppShell from "@/app/shell/AppShell";
import CompanyLauncher from "@/app/shell/CompanyLauncher";
import Toasts from "@/shared/components/Feedback/Toasts";
import TipHost from "@/shared/components/Overlays/TipHost";
import { usePushLinks } from "@/app/pwa/push";
import { useApplyBranding } from "@/shared/components/Identity/useBranding";
import Presentation from "@/demo/presentation/Presentation";
import DemoGate from "@/demo/DemoGate";

export default function App() {
    const [queryClient] = useState(createQueryClient);
    return (
        <QueryClientProvider client={queryClient}>
            <BrowserRouter>
                {/* the company's look (public, no sign-in needed): the demo's access page wears it too */}
                <Branding />
                {/* the demo server only: its access code before anything else */}
                <DemoGate>
                    <SessionProvider>
                        <AppRoutes />
                        <Toasts />
                        {/* the demo server only: the lead's self-playing presentation */}
                        <Presentation />
                        <TipHost />
                    </SessionProvider>
                </DemoGate>
            </BrowserRouter>
        </QueryClientProvider>
    );
}

/** The company's own look and name, on every page, signed in or not. */
function Branding() {
    useApplyBranding();
    return null;
}

/** A page that throws while rendering shows a calm error instead of a blank screen. */
function Boundary() {
    return (
        <ErrorBoundary FallbackComponent={CrashScreen}>
            {/* the signed-out pages load on demand; the shell has its own page skeleton */}
            <Suspense fallback={<BootScreen />}>
                <Outlet />
            </Suspense>
        </ErrorBoundary>
    );
}

export function AppRoutes() {
    usePushLinks();
    return (
        <Routes>
            <Route element={<Boundary />}>
                <Route path="/login" element={<PublicOnly><SignInPage /></PublicOnly>} />
                <Route path="/forgot-password" element={<PublicOnly><ForgotPasswordPage /></PublicOnly>} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="/accept-invitation" element={<PublicOnly><AcceptInvitationPage /></PublicOnly>} />

                {/* The client portal: its own session and pages, outside the staff guards and shell. */}
                <Route path="/portal" element={<PortalRoot />}>
                    <Route path="login" element={<PortalSignInPage />} />
                    <Route path="invite" element={<PortalInvitePage />} />
                    <Route path="forgot-password" element={<PortalForgotPasswordPage />} />
                    <Route path="reset-password" element={<PortalResetPasswordPage />} />
                    <Route element={<RequirePortalSession />}>
                        <Route index element={<PortalHomePage />} />
                        <Route path="projects/:projectId" element={<PortalProjectPage />} />
                    </Route>
                    <Route path="*" element={<NotFound home="/portal" />} />
                </Route>

                <Route element={<RequireSession />}>
                    <Route path="/change-password" element={<ChangePasswordPage />} />
                    <Route element={<RequirePasswordChanged />}>
                        {/* the preview of a project's client portal: a browser tab of its own, the client's page alone */}
                        <Route path="/design/projects/:id/portal-preview" element={<PortalPreviewPage />} />
                        <Route element={<LiveRoute />}>
                            <Route index element={<HomeRedirect />} />
                            <Route path="/no-access" element={<NoAccess />} />
                            <Route path="/open-push" element={<PushOpener />} />
                            {/* from Claude or ChatGPT: letting one connect, a change to confirm, and a link to a page */}
                            <Route path="/connect" element={<ConnectPage />} />
                            <Route path="/connect/change/:id" element={<ConnectorChangePage />} />
                            <Route path="/open" element={<OpenLinkPage />} />
                            <Route path="/company" element={<CompanyLauncher />} />
                            {import.meta.env.DEV && <Route path="/dev/kit" element={<KitGallery />} />}

                            <Route element={<AppShell />}>
                                <Route path="/company">
                                    {companyRoutes.map((route) => (
                                        <Route key={route.path} path={route.path} element={<CompanyPage route={route} />} />
                                    ))}
                                </Route>
                                <Route path="/website" element={<WebsiteGuard />}>
                                    <Route index element={<WebsiteHome />} />
                                    {websiteRoutes.map((route) => (
                                        <Route key={route.path} path={route.path} element={<CompanyPage route={route} />} />
                                    ))}
                                    <Route path="*" element={<NotFound />} />
                                </Route>
                                <Route path="/social" element={<SocialGuard />}>
                                    <Route index element={<SocialHome />} />
                                    {socialRoutes.map((route) => (
                                        <Route key={route.path} path={route.path} element={<CompanyPage route={route} />} />
                                    ))}
                                    <Route path="*" element={<NotFound />} />
                                </Route>
                                <Route path="/leads" element={<LeadsGuard />}>
                                    <Route index element={<LeadsHome />} />
                                    {leadsRoutes.map((route) => (
                                        <Route key={route.path} path={route.path} element={<CompanyPage route={route} />} />
                                    ))}
                                    <Route path="*" element={<NotFound />} />
                                </Route>
                                <Route path="/talent" element={<TalentGuard />}>
                                    <Route index element={<TalentHome />} />
                                    {talentRoutes.map((route) => (
                                        <Route key={route.path} path={route.path} element={<CompanyPage route={route} />} />
                                    ))}
                                    <Route path="*" element={<NotFound />} />
                                </Route>
                                <Route path="/:domain" element={<DomainGuard />}>
                                    <Route index element={<HomeRedirect />} />
                                    {domainRoutes.map((route) => (
                                        <Route key={route.path} path={route.path} element={<DomainPage route={route} />} />
                                    ))}
                                    <Route path="*" element={<NotFound />} />
                                </Route>
                            </Route>
                        </Route>
                    </Route>
                </Route>

                <Route path="*" element={<NotFound />} />
            </Route>
        </Routes>
    );
}
