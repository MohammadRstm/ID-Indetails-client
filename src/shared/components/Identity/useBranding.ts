import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { anonymous } from "@/api/http";
import type { Schemas } from "@/api/types";
import { DEFAULT_APP_NAME, setBrand } from "@/shared/brand";

type Branding = Schemas["BrandingResponse"];

/** The company's name, logo and look; public, so the sign-in page can show them too. */
export function useBranding() {
    return useQuery({
        queryKey: ["company", "branding"],
        queryFn: () => anonymous<Branding>("get", "/company/branding"),
        staleTime: 10 * 60_000,
    });
}

/**
 * The sign-in picture's and background mark's addresses, or null when there is none. Each file id changes with every
 * new picture, so a cached old one is never shown.
 */
export function useBrandPictures(): { signIn: string | null; mark: string | null } {
    const look = useBranding().data?.look;
    return {
        signIn: look?.signInPictureFileId != null ? `/api/company/sign-in-picture?v=${look.signInPictureFileId}` : null,
        mark: look?.backgroundMarkFileId != null ? `/api/company/background-mark?v=${look.backgroundMarkFileId}` : null,
    };
}

/** Puts the company's theme and orb on the page, and its name on the browser's tab, once its branding is known. */
export function useApplyBranding() {
    const branding = useBranding().data;
    useEffect(() => {
        if (!branding) return;
        setBrand({ name: branding.name, theme: branding.look?.theme ?? "default", orbStyle: branding.look?.orbStyle ?? "colour" });
        document.title = branding.name || DEFAULT_APP_NAME;
    }, [branding]);
}
