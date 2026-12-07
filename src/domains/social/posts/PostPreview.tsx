import { useState } from "react";
import { Segmented } from "@/shared/components/Forms/Filters";
import Icon from "@/shared/icons/Icon";
import { PlatformLogo, PlatformName } from "../PlatformLogo";
import VideoMark from "../library/VideoMark";
import { cx } from "@/shared/utils/cx";
import {
    PLACEMENT_LABEL, STORY_SHAPE, captionOf, feedShape, hashtagsIn, mentionsIn, whereOf, type Draft, type DraftPicture, type DraftTarget,
} from "./postRules";
import type { Placement, Platform, SocialPost, SocialPostAccount, SocialPostLimits } from "./postsApi";

type Props = {
    draft: Draft;
    accounts: SocialPostAccount[];
    limits: SocialPostLimits;
    /** The post as last saved: the shapes its pictures go out in come from it. */
    saved: SocialPost | null;
    thumbnailOf: (picture: DraftPicture) => string | null;
};

const keyOf = (t: DraftTarget) => `${t.accountId}:${t.placement}`;

const PLATFORMS: Platform[] = ["facebook", "instagram"];
const PLACEMENTS: Placement[] = ["feed", "story", "reel"];

/**
 * How each ticked place will look, by platform and then by place on it: the account, the picture or pictures in the shape the API says they will be sent in,
 * and the text the place carries, with the counts against the platform's limits. Neutral on purpose: it isn't a copy of
 * Facebook's or Instagram's own look. The counts are a typing aid; the API's checks decide.
 */
export default function PostPreview({ draft, accounts, limits, saved, thumbnailOf }: Props) {
    const [chosenPlatform, setChosenPlatform] = useState<Platform | null>(null);
    const [chosen, setChosen] = useState<string | null>(null);
    const [index, setIndex] = useState(0);
    const targets = draft.targets;
    if (targets.length === 0) return <p className="muted">Tick where the post goes to see how it will look.</p>;

    const platformOf = (t: DraftTarget): Platform =>
        accounts.find((a) => a.id === t.accountId)?.platform ?? saved?.targets.find((s) => s.accountId === t.accountId)?.platform ?? "facebook";
    const platforms = PLATFORMS.filter((p) => targets.some((t) => platformOf(t) === p));
    // until one is chosen, the platform of the first place ticked
    const platform = chosenPlatform && platforms.includes(chosenPlatform) ? chosenPlatform : platformOf(targets[0]);
    // the places chosen for that platform: a post, a story, a reel, in that order
    const places = targets.filter((t) => platformOf(t) === platform).sort((a, b) => PLACEMENTS.indexOf(a.placement) - PLACEMENTS.indexOf(b.placement));
    const target = places.find((t) => keyOf(t) === chosen) ?? places[0];
    const account = accounts.find((a) => a.id === target.accountId);
    const accountName = account?.name ?? saved?.targets.find((t) => t.accountId === target.accountId)?.accountName ?? "Account";
    const where = whereOf(platform, target.placement);
    const text = captionOf(draft.caption, target.own ? target.caption : null);
    // a reel is vertical like a story
    const story = target.placement === "story" || target.placement === "reel";
    // a story holds one picture
    const shown = story ? draft.pictures.slice(0, 1) : draft.pictures;
    const at = Math.min(index, Math.max(0, shown.length - 1));
    const picture = shown[at];
    const fresh = picture && saved?.media.find((m) => m.assetId === picture.assetId);
    const fit = fresh && (story ? fresh.vertical : fresh.feed);
    // a picture somebody edited for this shape is exactly what goes out: it is shown instead of the working copy
    const render = fresh && (story ? fresh.verticalRender : fresh.feedRender);
    const edited = render?.edited && render.url ? render : null;
    // the saved fit is what goes out; a picture not saved yet is shown in its own shape, kept within what Instagram's feed takes
    const ratio = edited ? edited.width / edited.height : fit ? fit.width / fit.height : story ? STORY_SHAPE : feedShape(picture?.width ?? null, picture?.height ?? null);
    const video = picture && picture.kind === "video" ? fresh?.video ?? null : null;
    const unsaved = draft.pictures.some((p) => !saved?.media.some((m) => m.assetId === p.assetId));

    return (
        <div className="post-preview">
            <Segmented aria-label="Preview of" value={platform} onChange={(v) => { setChosenPlatform(v); setChosen(null); setIndex(0); }}
                options={platforms.map((p) => ({ value: p, label: <PlatformName platform={p} size={14} /> }))} />
            <Segmented aria-label="Place" value={keyOf(target)} onChange={(v) => { setChosen(v); setIndex(0); }}
                options={places.map((t) => ({ value: keyOf(t), label: PLACEMENT_LABEL[t.placement] }))} />
            <div className="post-card" role="tabpanel" aria-label={`Preview of the ${where}`}>
                <div className="post-card-head"><PlatformLogo platform={platform} size={20} /><strong>{accountName}</strong><span className="muted">{where}</span></div>
                {picture && picture.kind === "video" ? (
                    <div className="post-frame is-video" style={{ aspectRatio: String(STORY_SHAPE) }}>
                        {(video?.state === "ready" && video.url) || fresh?.workingUrl ? (
                            // while its file is being made it is shown as it will be framed: filling the frame when its cut says so, otherwise whole on black
                            <video key={video?.url ?? fresh?.workingUrl} controls muted playsInline preload="metadata" aria-label={`Preview of ${picture.name}`}
                                poster={thumbnailOf(picture) ?? undefined} src={(video?.state === "ready" && video.url) || fresh?.workingUrl || undefined}
                                style={{ objectFit: video?.state !== "ready" && video?.cut?.fill ? "cover" : "contain" }} />
                        ) : (
                            <>{thumbnailOf(picture) && <img src={thumbnailOf(picture)!} alt="" />}<VideoMark seconds={picture.durationSeconds} /></>
                        )}
                    </div>
                ) : picture ? (
                    <div className={cx("post-frame", story && "story")} style={{ aspectRatio: String(ratio) }}>
                        {thumbnailOf(picture) && <img src={edited?.url ?? ((fresh && fresh.workingUrl) || thumbnailOf(picture)!)} alt={picture.altText || ""} />}
                        {shown.length > 1 && <span className="post-frame-count" aria-live="polite">{at + 1} / {shown.length}</span>}
                    </div>
                ) : (
                    <div className="post-frame post-frame-empty muted">No pictures</div>
                )}
                {shown.length > 1 && (
                    <div className="row post-frame-nav">
                        <button type="button" className="btn btn-sm" disabled={at === 0} onClick={() => setIndex(at - 1)}><Icon name="chevronLeft" />Previous picture</button>
                        <button type="button" className="btn btn-sm" disabled={at === shown.length - 1} onClick={() => setIndex(at + 1)}>Next picture<Icon name="chevronRight" /></button>
                    </div>
                )}
                <p className="post-card-text">{text || <span className="muted">No text</span>}</p>
            </div>
            {unsaved && <p className="muted post-note">Save to see the checks.</p>}
            <Counts text={text} platform={platform} placement={target.placement} limits={limits} />
        </div>
    );
}

/** The text's counts against what the platform takes; only a post's caption is counted, as the API's checks do. */
function Counts({ text, platform, placement, limits }: { text: string; platform: SocialPostAccount["platform"]; placement: DraftTarget["placement"]; limits: SocialPostLimits }) {
    if (placement === "story") return null;
    const rows = [{ label: "Characters", n: text.length, max: platform === "instagram" ? limits.instagramCaption : limits.facebookCaption }];
    if (platform === "instagram") {
        rows.push({ label: "Hashtags", n: hashtagsIn(text), max: limits.instagramHashtags }, { label: "Mentions", n: mentionsIn(text), max: limits.instagramMentions });
    }
    return (
        <ul className="post-counts" aria-label="Counts">
            {rows.map((r) => (
                <li key={r.label} className={cx(r.n > r.max && "over")}>
                    {r.label}: {r.n.toLocaleString("en-US")} / {r.max.toLocaleString("en-US")}{r.n > r.max && <strong> · over the limit</strong>}
                </li>
            ))}
        </ul>
    );
}
