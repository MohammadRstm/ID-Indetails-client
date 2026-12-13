import { useRef, useState } from "react";
import { FieldError } from "@/shared/components/Forms/Field";
import { Segmented, SwitchRow } from "@/shared/components/Forms/Filters";
import { uploadFile } from "@/shared/files/upload";
import { useSetBrandPicture, useSetBranding, type CompanySettings } from "./settingsApi";
import { notSaved, saved } from "./settingsToasts";

type Look = CompanySettings["branding"];

/** Pictures the API stores as photos: what it refuses is said here, before anything is uploaded. */
const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/heic", "image/heif"];

/**
 * Settings → Company → Branding: how the app looks for everyone, besides the company's name and logo. Each company
 * (each lead on the demo server) keeps its own look in its data. Left as they are, the app looks as it always has.
 */
export default function CompanyLook({ look }: { look: Look }) {
    const save = useSetBranding();
    const change = (next: Partial<Pick<Look, "theme" | "orbStyle">>) =>
        save.mutate({ theme: look.theme, orbStyle: look.orbStyle, ...next }, { onSuccess: saved("Branding updated", "Everyone sees it the next time a page loads"), onError: notSaved });
    return (
        <div className="panel" style={{ marginTop: 14 }}>
            <div className="panel-head">
                <div>
                    <div className="panel-title">Branding</div>
                    <div className="panel-sub">How the app looks for everyone, with the company's name and logo. Leave these as they are for the app's own look.</div>
                </div>
            </div>
            <div className="panel-body">
                <SwitchRow title="Colours" description="The app's own teal, or black and white with greys for charts. Each person still picks light or dark." control={
                    <Segmented value={look.theme} aria-label="Colours" disabled={save.isPending} onChange={(theme) => change({ theme })}
                        options={[{ value: "default", label: "Teal" }, { value: "monochrome", label: "Black and white" }]} />
                } />
                <SwitchRow title="Proton's orb" description="Violet to pink, or in greys to sit with black and white." control={
                    <Segmented value={look.orbStyle} aria-label="Proton's orb" disabled={save.isPending} onChange={(orbStyle) => change({ orbStyle })}
                        options={[{ value: "colour", label: "Colour" }, { value: "greyscale", label: "Greyscale" }]} />
                } />
                <BrandPicture picture="sign-in-picture" title="Sign-in picture" fileId={look.signInPictureFileId}
                    description="Shown beside the sign-in form on a computer; a phone shows the form alone. Without one, the sign-in page is plain." />
                <BrandPicture picture="background-mark" title="Background mark" fileId={look.backgroundMarkFileId}
                    description="Shown faintly behind the home page and the sign-in form, in place of the company's own mark. A mark on a clear background works best." />
            </div>
        </div>
    );
}

function BrandPicture({ picture, title, description, fileId }: {
    picture: "sign-in-picture" | "background-mark";
    title: string;
    description: string;
    fileId: number | null;
}) {
    const set = useSetBrandPicture(picture);
    const fileRef = useRef<HTMLInputElement>(null);
    const [uploading, setUploading] = useState(false);
    const [wrongType, setWrongType] = useState<string | null>(null);

    async function pick(file: File | undefined) {
        if (!file) return;
        if (!PICTURE_TYPES.includes(file.type)) {
            setWrongType(`${file.name} isn't a picture: choose a PNG, JPEG or WebP.`);
            return;
        }
        setWrongType(null);
        setUploading(true);
        try {
            const uploaded = await uploadFile(file);
            await set.mutateAsync(uploaded.id);
            saved(`${title} updated`)();
        } catch (e) {
            notSaved(e);
        } finally {
            setUploading(false);
        }
    }

    return (
        <SwitchRow title={title} description={description} control={
            <div>
                <div className="row" style={{ gap: 8 }}>
                    {fileId != null && (
                        <img src={`/api/company/${picture}?v=${fileId}`} alt={title} height={34}
                            style={{ height: 34, width: "auto", maxWidth: 90, objectFit: "contain", borderRadius: 4, border: "1px solid var(--line)" }} />
                    )}
                    <button className="btn btn-sm" disabled={uploading || set.isPending} onClick={() => fileRef.current?.click()}>
                        {uploading ? "Uploading…" : fileId != null ? "Replace" : "Upload"}
                    </button>
                    {fileId != null && (
                        <button className="btn btn-sm btn-quiet" disabled={uploading || set.isPending}
                            onClick={() => set.mutate(null, { onSuccess: saved(`${title} removed`), onError: notSaved })}>Remove</button>
                    )}
                    <input ref={fileRef} type="file" accept={PICTURE_TYPES.join(",")} hidden aria-label={`${title} file`}
                        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void pick(f); }} />
                </div>
                <FieldError message={wrongType ?? undefined} />
            </div>
        } />
    );
}
