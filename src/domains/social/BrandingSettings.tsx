import { useState } from "react";
import { toApiError } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { notSaved, saved } from "@/domains/shared/settings/settingsToasts";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import CharCount from "@/shared/components/Forms/CharCount";
import { FieldError } from "@/shared/components/Forms/Field";
import type { SocialAsset } from "./library/libraryApi";
import PicturePicker from "./posts/PicturePicker";
import { useSaveSocialBranding, useSocialSettings, type SocialSettings } from "./socialApi";

/** Settings → On your posts: the company logo the picture editor offers, and the closing line a post's text can add (any social media permission to look, social:publish to change). */
export default function BrandingSettings() {
    const query = useSocialSettings();
    const settings = query.data;
    return (
        <div className="panel" style={{ marginTop: 16 }}>
            <div className="panel-head"><div><div className="panel-title">On your posts</div></div></div>
            <div className="panel-body">
                {settings ? <Branding settings={settings} />
                    : loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the settings for your posts" /> : <SkeletonLines lines={4} />}
            </div>
        </div>
    );
}

/** The logo as the form shows it: the picture just chosen, or the one the settings hold. */
type Shown = { name: string; thumbnailUrl: string | null };

function Branding({ settings: s }: { settings: SocialSettings }) {
    const canEdit = usePermissions().has(P.SOCIAL_PUBLISH);
    const save = useSaveSocialBranding();
    const [logoId, setLogoId] = useState<number | null>(s.logo?.assetId ?? null);
    const [chosen, setChosen] = useState<SocialAsset | null>(null);
    const [line, setLine] = useState(s.captionSignOff ?? "");
    const [picking, setPicking] = useState(false);

    const logo: Shown | null = logoId == null ? null : chosen?.id === logoId ? chosen : s.logo?.assetId === logoId ? s.logo : null;
    const changed = logoId !== (s.logo?.assetId ?? null) || line.trim() !== (s.captionSignOff ?? "");
    const long = line.trim().length > s.maxSignOffLength;
    const refused = save.error != null ? toApiError(save.error).fieldErrors : {};

    const reset = () => { setLogoId(s.logo?.assetId ?? null); setChosen(null); setLine(s.captionSignOff ?? ""); save.reset(); };
    const submit = () => {
        if (long || !changed) return;
        save.mutate({ logoAssetId: logoId, captionSignOff: line.trim() || null }, { onSuccess: saved("Saved", "Applies to new edits and posts"), onError: notSaved });
    };

    return (
        <>
            {!canEdit && <p className="hint" style={{ marginBottom: 8 }}>Only someone who can publish to social media can change these.</p>}
            <div className="field">
                <span className="label" id="s-logo-label">Logo</span>
                <div className="row" style={{ gap: 12 }} role="group" aria-labelledby="s-logo-label">
                    <span className="lib-thumb post-pic-thumb">{logo?.thumbnailUrl && <img src={logo.thumbnailUrl} alt="" />}</span>
                    <div className="grow">
                        <div>{logo ? <strong>{logo.name}</strong> : <span className="muted">No logo chosen</span>}</div>
                        {canEdit && (
                            <div className="row" style={{ gap: 8, marginTop: 6 }}>
                                <button type="button" className="btn btn-sm" onClick={() => setPicking(true)}>Choose from the library</button>
                                {logoId != null && <button type="button" className="btn btn-sm" onClick={() => { setLogoId(null); setChosen(null); save.reset(); }}>Remove</button>}
                            </div>
                        )}
                    </div>
                </div>
                <FieldError message={refused.logoAssetId} />
                <div className="hint">The picture editor offers it to put on a post's pictures. A PNG with a see-through background works best. While it is the logo, the picture is kept in the library.</div>
            </div>
            <div className="field mt-s">
                <label className="label" htmlFor="s-sign-off">Closing line</label>
                <textarea id="s-sign-off" className="textarea" rows={3} value={line} disabled={!canEdit} placeholder="For example a slogan, how to reach the company or its usual hashtags"
                    onChange={(e) => { setLine(e.target.value); if (save.error) save.reset(); }} />
                <CharCount length={line.trim().length} max={s.maxSignOffLength} />
                <FieldError message={long ? `The closing line can be at most ${s.maxSignOffLength} characters.` : refused.captionSignOff} />
                <div className="hint">A post's text can add it on a paragraph of its own with <em>Add closing line</em>.</div>
            </div>
            {canEdit && changed && (
                <div className="row" style={{ gap: 8, marginTop: 10 }}>
                    <button type="button" className="btn btn-sm" onClick={reset}>Cancel</button>
                    <button type="button" className="btn btn-sm btn-primary" disabled={save.isPending || long} onClick={submit}>Save</button>
                </div>
            )}
            {picking && (
                <PicturePicker taken={[]} max={1} single={{ title: "Choose the logo", sub: "Choose a picture from the library.", confirm: "Use as logo" }}
                    onAdd={([asset]) => { setLogoId(asset.id); setChosen(asset); setPicking(false); save.reset(); }} onClose={() => setPicking(false)} />
            )}
        </>
    );
}
