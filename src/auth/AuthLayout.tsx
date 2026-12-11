import type { ReactNode } from "react";
import { whatsAppLink } from "@/app/contact/contact";
import BrandBackdrop from "@/shared/components/Identity/BrandBackdrop";
import Logo from "@/shared/components/Identity/Logo";
import { useAppName } from "@/shared/brand";
import { useBranding, useBrandPictures } from "@/shared/components/Identity/useBranding";

type AuthLayoutProps = {
    title: string;
    sub?: ReactNode;
    children: ReactNode;
};

/**
 * The prototype's sign-in card: logo, a heading, and the form under it, with the developer's WhatsApp for anyone stuck.
 * A company's own look adds its mark faintly behind the form and its sign-in picture beside it (Settings → Branding).
 */
export default function AuthLayout({ title, sub, children }: AuthLayoutProps) {
    const branding = useBranding();
    const appName = useAppName();
    const pictures = useBrandPictures();
    return (
        <div className={["auth", !pictures.signIn && "auth-solo", pictures.mark && "auth-marked"].filter(Boolean).join(" ")}>
            {pictures.mark && <BrandBackdrop src={pictures.mark} />}
            <div className="auth-pane">
                <div className="auth-card">
                    <div className="row" style={{ gap: 10 }}>
                        <Logo size={34} />
                        <div>
                            <div className="logo-name" style={{ fontSize: 16 }}>{appName}</div>
                            <div className="logo-sub">{branding.data?.name ?? ""}</div>
                        </div>
                    </div>
                    <div>
                        <h1 className="auth-h">{title}</h1>
                        {sub && <p className="muted" style={{ marginTop: 4 }}>{sub}</p>}
                    </div>
                    {children}
                    {branding.data?.supportWhatsApp && (
                        <p className="hint">
                            Trouble signing in?{" "}
                            <a className="link" href={whatsAppLink(branding.data.supportWhatsApp, `Contact the developer (${appName})`)} target="_blank" rel="noreferrer">
                                WhatsApp the developer
                            </a>
                        </p>
                    )}
                </div>
            </div>
            {pictures.signIn && <div className="auth-side auth-picture" data-testid="sign-in-picture" style={{ backgroundImage: `url("${pictures.signIn}")` }} aria-hidden="true" />}
        </div>
    );
}
