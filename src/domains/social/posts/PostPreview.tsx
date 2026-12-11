import { useState, type ReactNode } from "react";
import Logo from "@/shared/components/Identity/Logo";
import { Segmented } from "@/shared/components/Forms/Filters";
import Icon from "@/shared/icons/Icon";
import { PlatformName } from "../PlatformLogo";
import { Glyph, StatusBar } from "./PhoneGlyphs";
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
 * How each ticked place will look, by platform and then by place on it: a phone showing the post as Instagram or Facebook
 * opens it, with the picture or pictures in the shape the API says they will be sent in and the text the place carries,
 * then the counts against the platform's limits. The counts are a typing aid; the API's checks decide.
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

    const media = picture ? (
        <Media picture={picture} story={story} ratio={ratio} edited={edited?.url ?? null} working={fresh?.workingUrl ?? null} video={video}
            thumbnail={thumbnailOf(picture)} at={at} count={shown.length} onMove={setIndex} />
    ) : <div className={cx("post-frame post-frame-empty", story && "story")}>No pictures</div>;
    const caption = text ? <span className="phone-text">{linked(text)}</span> : <span className="phone-none">No text</span>;
    // Instagram writes a username without its @
    const view = { platform, name: platform === "instagram" ? accountName.replace(/^@/, "") : accountName, media, caption, count: shown.length, at };

    return (
        <div className="post-preview">
            <Segmented aria-label="Preview of" value={platform} onChange={(v) => { setChosenPlatform(v); setChosen(null); setIndex(0); }}
                options={platforms.map((p) => ({ value: p, label: <PlatformName platform={p} size={14} /> }))} />
            <Segmented aria-label="Place" value={keyOf(target)} onChange={(v) => { setChosen(v); setIndex(0); }}
                options={places.map((t) => ({ value: keyOf(t), label: PLACEMENT_LABEL[t.placement] }))} />
            <div className="phone" data-platform={platform} role="tabpanel" aria-label={`Preview of the ${where}`}>
                <div className={cx("phone-screen", story && "dark")}>
                    <span className="phone-island" aria-hidden="true" />
                    <StatusBar />
                    {story ? <Vertical {...view} reel={target.placement === "reel"} />
                        : platform === "instagram" ? <InstagramPost {...view} /> : <FacebookPost {...view} />}
                    <span className="phone-home" aria-hidden="true" />
                </div>
            </div>
            {unsaved && <p className="muted post-note">Save to see the checks.</p>}
            <Counts text={text} platform={platform} placement={target.placement} limits={limits} />
        </div>
    );
}

/** The text with its hashtags and mentions in the apps' link colour. */
function linked(text: string) {
    return text.split(/([#@][\p{L}\p{N}_.]*[\p{L}\p{N}_])/u).map((part, i) => (i % 2 ? <span key={i} className="phone-tag">{part}</span> : part));
}

type View = { platform: Platform; name: string; media: ReactNode; caption: ReactNode; count: number; at: number };

/** The account's round picture: the company's logo, as its Page and profile use it. */
function Avatar({ size, ring }: { size: number; ring?: boolean }) {
    return <span className={cx("phone-avatar", ring && "ring")} style={{ width: size, height: size }}><Logo size={size} /></span>;
}

/** A post opened from the account's profile on Instagram: the post, its buttons, then its caption under the account's name. */
function InstagramPost({ name, media, caption, count, at }: View) {
    return (
        <>
            <div className="phone-bar">
                <Glyph name="back" />
                <span className="phone-bar-title"><small>{name.toUpperCase()}</small>Posts</span>
                <span className="phone-bar-gap" />
            </div>
            <div className="phone-body">
                <div className="phone-post-head"><Avatar size={32} ring /><strong>{name}</strong><Icon name="dots" /></div>
                {media}
                <div className="phone-actions">
                    <Glyph name="heart" /><Glyph name="comment" /><Glyph name="send" />
                    {count > 1 && <span className="phone-dots" aria-hidden="true">{Array.from({ length: count }, (_, i) => <i key={i} className={cx(i === at && "on")} />)}</span>}
                    <span className="phone-push"><Glyph name="save" /></span>
                </div>
                <p className="phone-caption"><strong>{name}</strong> {caption}</p>
                <p className="phone-when">Just now</p>
            </div>
            <nav className="phone-tabs" aria-hidden="true">
                <Icon name="home" /><Icon name="search" /><Glyph name="newPost" /><Glyph name="reels" /><Avatar size={24} />
            </nav>
        </>
    );
}

/** A Page's post opened on Facebook: the text above the pictures, then Like, Comment and Share. */
function FacebookPost({ name, media, caption }: View) {
    return (
        <>
            <div className="phone-bar">
                <Glyph name="back" />
                <span className="phone-bar-title">{name}'s post</span>
                <Icon name="search" />
            </div>
            <div className="phone-body">
                <div className="phone-post-head fb">
                    <Avatar size={40} />
                    <span className="phone-who"><strong>{name}</strong><small>Just now · <Glyph name="globe" size={11} /></small></span>
                    <Icon name="dots" /><Icon name="x" />
                </div>
                <p className="phone-caption fb">{caption}</p>
                {media}
                <div className="phone-fb-actions">
                    <span><Glyph name="like" size={19} />Like</span><span><Glyph name="comment" size={19} />Comment</span><span><Glyph name="share" size={19} />Share</span>
                </div>
            </div>
            <nav className="phone-tabs" aria-hidden="true">
                <Icon name="home" /><Icon name="video" /><Glyph name="people" /><Glyph name="store" /><Icon name="bell" /><Icon name="menu" />
            </nav>
        </>
    );
}

/** A story or a reel: the picture or video on black, with the app's buttons over it. */
function Vertical({ platform, name, media, caption, reel }: View & { reel: boolean }) {
    return (
        <div className="phone-vertical">
            {media}
            {reel ? (
                <>
                    <div className="phone-over phone-over-top"><strong className="phone-reels">Reels</strong></div>
                    <div className="phone-over phone-over-side">
                        {platform === "instagram"
                            ? <><Glyph name="heart" size={26} /><Glyph name="comment" size={26} /><Glyph name="send" size={26} /></>
                            : <><Glyph name="like" size={26} /><Glyph name="comment" size={26} /><Glyph name="share" size={26} /></>}
                        <Icon name="dots" />
                    </div>
                    <div className="phone-over phone-over-bottom phone-over-reel">
                        <div className="phone-post-head"><Avatar size={28} /><strong>{name}</strong><span className="phone-follow">Follow</span></div>
                        <p className="phone-caption clamp">{caption}</p>
                    </div>
                </>
            ) : (
                <>
                    <div className="phone-over phone-over-top">
                        <span className="phone-progress"><i /></span>
                        <div className="phone-post-head"><Avatar size={30} /><strong>{name}</strong><small>Just now</small><span className="phone-push"><Icon name="dots" /><Icon name="x" /></span></div>
                    </div>
                    <div className="phone-over phone-over-bottom">
                        <span className="phone-reply">{platform === "instagram" ? "Send message" : "Reply…"}</span>
                        {platform === "instagram" ? <><Glyph name="heart" size={24} /><Glyph name="send" size={24} /></> : <Glyph name="like" size={24} />}
                    </div>
                </>
            )}
        </div>
    );
}

type MediaProps = {
    picture: DraftPicture; story: boolean; ratio: number; edited: string | null; working: string | null;
    video: { state: string; url?: string | null; cut?: { fill: boolean } | null } | null; thumbnail: string | null;
    at: number; count: number; onMove: (i: number) => void;
};

/** The picture or video in the shape it goes out in, with arrows and a count when there are several. */
function Media({ picture, story, ratio, edited, working, video, thumbnail, at, count, onMove }: MediaProps) {
    if (picture.kind === "video") {
        const src = (video?.state === "ready" && video.url) || working;
        return (
            <div className="post-frame story is-video" style={{ aspectRatio: String(STORY_SHAPE) }}>
                {src ? (
                    // while its file is being made it is shown as it will be framed: filling the frame when its cut says so, otherwise whole on black
                    <video key={src} controls muted playsInline preload="metadata" aria-label={`Preview of ${picture.name}`} poster={thumbnail ?? undefined}
                        src={src} style={{ objectFit: video?.state !== "ready" && video?.cut?.fill ? "cover" : "contain" }} />
                ) : (
                    <>{thumbnail && <img src={thumbnail} alt="" />}<VideoMark seconds={picture.durationSeconds} /></>
                )}
            </div>
        );
    }
    return (
        <div className={cx("post-frame", story && "story")} style={{ aspectRatio: String(ratio) }}>
            {thumbnail && <img src={edited ?? (working || thumbnail)} alt={picture.altText || ""} />}
            {count > 1 && (
                <>
                    <span className="post-frame-count" aria-live="polite">{at + 1} / {count}</span>
                    {at > 0 && <button type="button" className="phone-arrow prev" aria-label="Previous picture" onClick={() => onMove(at - 1)}><Icon name="chevronLeft" /></button>}
                    {at < count - 1 && <button type="button" className="phone-arrow next" aria-label="Next picture" onClick={() => onMove(at + 1)}><Icon name="chevronRight" /></button>}
                </>
            )}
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
