import { useId, type ReactNode } from "react";
import type { Placement, Platform } from "./posts/postsApi";
import { PLATFORM_NAME, whereOf } from "./posts/postRules";

/** A platform's mark, drawn inline. Decorative: the platform's name always stays as text beside it. */
export function PlatformLogo({ platform, size = 16 }: { platform: Platform; size?: number }) {
    const gradient = useId();
    return platform === "facebook" ? (
        <svg className="platform-logo" data-platform="facebook" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="12" r="12" fill="#1877F2" />
            <path fill="#fff" d="M16.67 15.47 17.2 12h-3.33V9.75c0-.95.47-1.88 1.96-1.88h1.52V4.92s-1.38-.24-2.7-.24c-2.75 0-4.55 1.67-4.55 4.68V12H7.05v3.47h3.05V24a12.1 12.1 0 0 0 3.77 0v-8.53h2.8Z" />
        </svg>
    ) : (
        <svg className="platform-logo" data-platform="instagram" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <defs>
                <linearGradient id={gradient} x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0" stopColor="#FEDA75" />
                    <stop offset="0.3" stopColor="#FA7E1E" />
                    <stop offset="0.55" stopColor="#D62976" />
                    <stop offset="0.8" stopColor="#962FBF" />
                    <stop offset="1" stopColor="#4F5BD5" />
                </linearGradient>
            </defs>
            <rect width="24" height="24" rx="6.5" fill={`url(#${gradient})`} />
            <rect x="5" y="5" width="14" height="14" rx="4.2" fill="none" stroke="#fff" strokeWidth="1.8" />
            <circle cx="12" cy="12" r="3.3" fill="none" stroke="#fff" strokeWidth="1.8" />
            <circle cx="16.2" cy="7.8" r="1.1" fill="#fff" />
        </svg>
    );
}

/** The platform's logo and its name, side by side. */
export function PlatformName({ platform, size }: { platform: Platform; size?: number }) {
    return <span className="platform-name"><PlatformLogo platform={platform} size={size} />{PLATFORM_NAME[platform]}</span>;
}

/** "Instagram story" with the platform's logo before it. */
export function Where({ platform, placement, size, children }: { platform: Platform; placement: Placement; size?: number; children?: ReactNode }) {
    return <span className="platform-name"><PlatformLogo platform={platform} size={size} />{whereOf(platform, placement)}{children}</span>;
}
