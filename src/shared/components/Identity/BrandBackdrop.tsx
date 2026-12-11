import { useBrand } from "@/shared/brand";

/**
 * The company's own mark, faint and centred behind a page (the home page, the sign-in form), from Settings → Branding.
 * Decoration only.
 */
export default function BrandBackdrop({ src }: { src: string }) {
    const monochrome = useBrand().theme === "monochrome";
    return (
        <div className="launch-backdrop brand-backdrop" aria-hidden="true">
            <div className="launch-backdrop-center">
                <img src={src} alt="" className={monochrome ? "launch-backdrop-mark brand-art" : "launch-backdrop-mark"} />
            </div>
        </div>
    );
}
