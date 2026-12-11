import { useState, type CSSProperties, type ReactNode } from "react";
import { fmtDate, fmtTime } from "@/shared/format/time";
import Logo from "@/shared/components/Identity/Logo";
import { Segmented } from "@/shared/components/Forms/Filters";
import Icon from "@/shared/icons/Icon";
import { PlatformName } from "../PlatformLogo";
import { Glyph, StatusBar } from "./PhoneGlyphs";
import { usePhoneDrag } from "./usePhoneDrag";
import VideoMark from "../library/VideoMark";
import { cx } from "@/shared/utils/cx";
import {
    PLACEMENT_LABEL, STORY_SHAPE, captionOf, feedShape, hashtagsIn, mentionsIn, whereOf, type Draft, type DraftPicture, type DraftTarget,
} from "./postRules";
import type { SocialCampaign } from "../campaigns/campaignsApi";
import type { Placement, Platform, SocialPost, SocialPostAccount, SocialPostLimits } from "./postsApi";

type Props = {
    draft: Draft;
    accounts: SocialPostAccount[];
    limits: SocialPostLimits;
    /** The post as last saved: the shapes its pictures go out in come from it. */
    saved: SocialPost | null;
    thumbnailOf: (picture: DraftPicture) => string | null;
    /** The campaign's other posts: they fill the feed under this one, as the app would show them on scrolling. */
    others?: SocialCampaign["posts"];
};

const keyOf = (t: DraftTarget) => `${t.accountId}:${t.placement}`;

const PLATFORMS: Platform[] = ["facebook", "instagram"];
const PLACEMENTS: Placement[] = ["feed", "story", "reel"];

/**
 * How each ticked place will look, by platform and then by place on it: a phone showing the post as Instagram or Facebook
 * opens it, with the picture or pictures in the shape the API says they will be sent in and the text the place carries,
 * then the counts against the platform's limits. The counts are a typing aid; the API's checks decide.
 */
export default function PostPreview({ draft, accounts, limits, saved, thumbnailOf, others = [] }: Props) {
    const [chosenPlatform, setChosenPlatform] = useState<Platform | null>(null);
    const [chosen, setChosen] = useState<string | null>(null);
    const [index, setIndex] = useState(0);
    // Facebook opens a picture of a post with several full screen, as its photo viewer
    const [viewing, setViewing] = useState(false);
    // the screen is dragged as a phone's: the feed scrolls, the pictures swipe
    const gestures = usePhoneDrag(setIndex);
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
    const ratio = picture?.kind === "video" ? STORY_SHAPE
        : edited ? edited.width / edited.height : fit ? fit.width / fit.height : story ? STORY_SHAPE : feedShape(picture?.width ?? null, picture?.height ?? null);
    const video = picture && picture.kind === "video" ? fresh?.video ?? null : null;
    // every picture side by side, so a swipe pulls the next one in as the apps do
    const slides = shown.map((p): Slide => {
        const m = saved?.media.find((x) => x.assetId === p.assetId);
        const r = m && (story ? m.verticalRender : m.feedRender);
        const thumb = thumbnailOf(p);
        const src = p.kind === "video" ? thumb : thumb ? (r?.edited && r.url ? r.url : null) ?? (m?.workingUrl || thumb) : null;
        return { src, alt: p.kind === "video" ? "" : p.altText.trim(), video: p.kind === "video", seconds: p.durationSeconds };
    });
    const playing = picture?.kind === "video" ? {
        src: (video?.state === "ready" && video.url) || fresh?.workingUrl || null, poster: thumbnailOf(picture), name: picture.name,
        fill: video?.state !== "ready" && !!video?.cut?.fill,
    } : null;
    const unsaved = draft.pictures.some((p) => !saved?.media.some((m) => m.assetId === p.assetId));

    const media = picture ? (
        <Media slides={slides} at={at} story={story} ratio={ratio} playing={playing} onMove={setIndex} />
    ) : <div className={cx("post-frame post-frame-empty", story && "story")}>No pictures</div>;
    const caption = text ? <span className="phone-text">{linked(text)}</span> : <span className="phone-none">No text</span>;
    // Instagram writes a username without its @
    // when it goes out, as the apps write a post's time; a draft reads as just posted
    const out = saved?.publishedAt ?? saved?.scheduledAt ?? null;
    const when = out ? (platform === "facebook" && !story ? `${fmtDate(out)} at ${fmtTime(out)}` : fmtDate(out)) : "Just now";
    // each picture's working copy, for Facebook's collage of a post with several
    const tiles = shown.map((p) => ({ name: p.name, kind: p.kind, src: saved?.media.find((m) => m.assetId === p.assetId)?.workingUrl || thumbnailOf(p) }));
    const view: View = {
        platform, name: platform === "instagram" ? accountName.replace(/^@/, "") : accountName, media, caption, text, count: shown.length, at, when,
        onMove: setIndex, tiles, viewing, onView: (i) => { if (i != null) setIndex(i); setViewing(i != null); },
        below: nextInFeed(others, platform, out),
    };

    return (
        <div className="post-preview">
            <Segmented aria-label="Preview of" value={platform} onChange={(v) => { setChosenPlatform(v); setChosen(null); setIndex(0); setViewing(false); }}
                options={platforms.map((p) => ({ value: p, label: <PlatformName platform={p} size={14} /> }))} />
            <Segmented aria-label="Place" value={keyOf(target)} onChange={(v) => { setChosen(v); setIndex(0); setViewing(false); }}
                options={places.map((t) => ({ value: keyOf(t), label: PLACEMENT_LABEL[t.placement] }))} />
            <div className="phone" data-platform={platform} role="tabpanel" aria-label={`Preview of the ${where}`}>
                <div className={cx("phone-screen", (story || (viewing && platform === "facebook")) && "dark")} {...gestures}>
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

/**
 * A caption cut as a feed shows it: its first lines up to a length, then "… more" (Instagram) or "… See more"
 * (Facebook). Cut by lines rather than clipped, so a blank line or a long word never leaves part of a line showing.
 */
function Cut({ text, lines, length, more }: { text: string; lines: number; length: number; more: string }) {
    const all = text.split("\n");
    let kept = all.slice(0, lines).join("\n");
    let cut = all.length > lines;
    if (kept.length > length) {
        const space = kept.lastIndexOf(" ", length);
        kept = kept.slice(0, space > length * 0.6 ? space : length);
        cut = true;
    }
    kept = kept.trimEnd();
    return <>{linked(kept)}{cut && <>… <span className="phone-more-link">{more}</span></>}</>;
}

type Slide = { src: string | null; alt: string; video: boolean; seconds: number | null };

type Tile = { name: string; kind: DraftPicture["kind"]; src: string | null };
type View = {
    platform: Platform; name: string; media: ReactNode; caption: ReactNode; text: string; count: number; at: number; when: string;
    onMove: (i: number) => void; tiles: Tile[]; viewing: boolean; onView: (i: number | null) => void; below: Neighbour[];
};

/** A post shown under this one in the feed: a real one of the campaign, or a grey stand-in when there is none. */
type Neighbour = { id: number; caption: string; picture: string | null; when: string; stand?: boolean };

const timeOf = (p: SocialCampaign["posts"][number]) => p.publishedAt ?? p.scheduledAt ?? null;

/**
 * The posts the feed shows under this one: the campaign's posts going out on the same platform's feed, the ones before
 * it first (a feed runs newest first, so they come next), then the ones after; two grey stand-ins when there are none.
 */
function nextInFeed(others: SocialCampaign["posts"], platform: Platform, out: string | null): Neighbour[] {
    const onFeed = others.filter((p) => p.targets.some((t) => t.platform === platform && t.placement === "feed"));
    const pool = onFeed.length > 0 ? onFeed : others;
    const at = out ?? new Date().toISOString();
    const dated = (p: SocialCampaign["posts"][number]) => timeOf(p) ?? p.updatedAt;
    const before = pool.filter((p) => dated(p) <= at).sort((a, b) => dated(b).localeCompare(dated(a)));
    const after = pool.filter((p) => dated(p) > at).sort((a, b) => dated(a).localeCompare(dated(b)));
    const picked = [...before, ...after].slice(0, 3).map((p) => {
        const time = timeOf(p);
        return { id: p.id, caption: p.caption, picture: p.thumbnailUrl, when: time ? fmtDate(time) : "Draft" };
    });
    return picked.length > 0 ? picked : [{ id: -1, caption: "", picture: null, when: "", stand: true }, { id: -2, caption: "", picture: null, when: "", stand: true }];
}

/** The posts under this one, in the platform's own look, cut off by the bottom of the screen as a feed is. */
function Below({ platform, name, below }: Pick<View, "platform" | "name" | "below">) {
    return (
        <div className="phone-more" aria-label="Other posts in the feed">
            {below.map((n) => (
                <article key={n.id} className={cx("phone-more-post", n.stand && "stand")} aria-hidden={n.stand || undefined}>
                    <div className={cx("phone-post-head", platform === "facebook" && "fb")}>
                        <Avatar size={platform === "facebook" ? 40 : 32} ring={platform === "instagram"} />
                        {platform === "facebook"
                            ? <span className="phone-who"><strong>{name}</strong><small>{n.stand ? <i className="phone-bone short" /> : <>{n.when} · <Glyph name="globe" size={11} /></>}</small></span>
                            : <strong>{name}</strong>}
                        <Icon name="dots" />
                    </div>
                    {platform === "facebook" && <p className="phone-caption fb">{n.stand ? <><i className="phone-bone" /><i className="phone-bone mid" /></> : <Cut text={n.caption} lines={3} length={120} more="See more" />}</p>}
                    <div className="phone-more-pic">{n.picture && <img src={n.picture} alt="" />}</div>
                    {platform === "facebook" ? (
                        <div className="phone-fb-actions"><span><Glyph name="like" size={19} />Like</span><span><Glyph name="comment" size={19} />Comment</span><span><Glyph name="share" size={19} />Share</span></div>
                    ) : (
                        <>
                            <div className="phone-actions"><Glyph name="heart" /><Glyph name="comment" /><Glyph name="send" /><span className="phone-push"><Glyph name="save" /></span></div>
                            <p className="phone-caption">{n.stand ? <><i className="phone-bone" /><i className="phone-bone mid" /></> : <><strong>{name}</strong> <Cut text={n.caption} lines={2} length={75} more="more" /></>}</p>
                            {!n.stand && <p className="phone-when">{n.when}</p>}
                        </>
                    )}
                </article>
            ))}
        </div>
    );
}

/** The account's round picture: the company's logo, as its Page and profile use it. */
function Avatar({ size, ring }: { size: number; ring?: boolean }) {
    return <span className={cx("phone-avatar", ring && "ring")} style={{ width: size, height: size }}><Logo size={size} /></span>;
}

/** A post opened from the account's profile on Instagram: the post, its buttons, then its caption under the account's name. */
function InstagramPost({ name, media, caption, count, at, when, onMove, below }: View) {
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
                    {count > 1 && (
                        <span className="phone-dots">
                            {Array.from({ length: count }, (_, i) => (
                                <button key={i} type="button" className={cx(i === at && "on")} aria-label={`Picture ${i + 1}`} aria-current={i === at || undefined} onClick={() => onMove(i)} />
                            ))}
                        </span>
                    )}
                    <span className="phone-push"><Glyph name="save" /></span>
                </div>
                <p className="phone-caption"><strong>{name}</strong> {caption}</p>
                <p className="phone-when">{when}</p>
                <Below platform="instagram" name={name} below={below} />
            </div>
            <nav className="phone-tabs" aria-hidden="true">
                <Icon name="home" /><Icon name="search" /><Glyph name="newPost" /><Glyph name="reels" /><Avatar size={24} />
            </nav>
        </>
    );
}

/**
 * A Page's post opened on Facebook: the text above the pictures, then Like, Comment and Share. Several pictures show as
 * Facebook lays them out, and one tapped opens on black with arrows, as its photo viewer does.
 */
function FacebookPost({ name, media, caption, when, count, tiles, viewing, onView, below }: View) {
    if (viewing) {
        return (
            <div className="phone-vertical phone-viewer">
                {media}
                <button type="button" className="phone-close" aria-label="Close the picture" onClick={() => onView(null)}><Icon name="x" /></button>
            </div>
        );
    }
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
                    <span className="phone-who"><strong>{name}</strong><small>{when} · <Glyph name="globe" size={11} /></small></span>
                    <Icon name="dots" /><Icon name="x" />
                </div>
                <p className="phone-caption fb">{caption}</p>
                {count > 1 ? <Collage tiles={tiles} onOpen={(i) => onView(i)} /> : media}
                <div className="phone-fb-actions">
                    <span><Glyph name="like" size={19} />Like</span><span><Glyph name="comment" size={19} />Comment</span><span><Glyph name="share" size={19} />Share</span>
                </div>
                <Below platform="facebook" name={name} below={below} />
            </div>
            <nav className="phone-tabs" aria-hidden="true">
                <Icon name="home" /><Icon name="video" /><Glyph name="people" /><Glyph name="store" /><Icon name="bell" /><Icon name="menu" />
            </nav>
        </>
    );
}

/** Facebook's layout of a post's pictures: two side by side, three or four under a big first one, five or more with the rest counted. */
function Collage({ tiles, onOpen }: { tiles: Tile[]; onOpen: (i: number) => void }) {
    const shown = tiles.slice(0, 5);
    const more = tiles.length - shown.length;
    return (
        <div className={`phone-collage n${shown.length}`}>
            {shown.map((t, i) => (
                <button key={i} type="button" className="phone-tile" aria-label={`Open picture ${i + 1}: ${t.name}`} onClick={() => onOpen(i)}>
                    {t.src && <img src={t.src} alt="" />}
                    {t.kind === "video" && <span className="phone-tile-play" aria-hidden="true"><Icon name="play" /></span>}
                    {i === shown.length - 1 && more > 0 && <span className="phone-tile-more">+{more}</span>}
                </button>
            ))}
        </div>
    );
}

/** A story or a reel: the picture or video on black, with the app's buttons over it. */
function Vertical({ platform, name, media, caption, text, reel, when }: View & { reel: boolean }) {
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
                        <p className="phone-caption reel">{text ? <Cut text={text} lines={1} length={55} more="more" /> : caption}</p>
                    </div>
                </>
            ) : (
                <>
                    <div className="phone-over phone-over-top">
                        <span className="phone-progress"><i /></span>
                        <div className="phone-post-head"><Avatar size={30} /><strong>{name}</strong><small>{when}</small><span className="phone-push"><Icon name="dots" /><Icon name="x" /></span></div>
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
    slides: Slide[]; at: number; story: boolean; ratio: number; onMove: (i: number) => void;
    /** The current picture when it is a video: the file it plays, and whether it fills the frame while its file is made. */
    playing: { src: string | null; poster: string | null; name: string; fill: boolean } | null;
};

/**
 * The pictures in the shape the current one goes out in, side by side on a strip that slides: a drag pulls the next one
 * in (see usePhoneDrag), and the arrows, the dots and the arrow keys move it too.
 */
function Media({ slides, at, story, ratio, playing, onMove }: MediaProps) {
    // the description shown, by the picture it belongs to, so moving on closes it
    const [altOf, setAltOf] = useState<number | null>(null);
    const count = slides.length;
    const go = (i: number) => { if (i >= 0 && i < count) onMove(i); };
    const alt = slides[at]?.alt ?? "";
    return (
        <div className={cx("post-frame", story && "story", playing && "is-video", count > 1 && "swipe")} style={{ aspectRatio: String(ratio) }}
            data-at={at} data-count={count} tabIndex={count > 1 ? 0 : undefined} aria-label={count > 1 ? `Picture ${at + 1} of ${count}` : undefined}
            onKeyDown={(e) => { if (e.key === "ArrowLeft") go(at - 1); else if (e.key === "ArrowRight") go(at + 1); }}>
            <div className="phone-track" style={{ "--at": at } as CSSProperties}>
                {slides.map((slide, i) => (
                    <div key={i} className="phone-slide" aria-hidden={i !== at || undefined}>
                        {i === at && playing ? (
                            playing.src ? (
                                // while its file is being made it is shown as it will be framed: filling the frame when its cut says so, otherwise whole on black
                                <video key={playing.src} controls muted playsInline preload="metadata" aria-label={`Preview of ${playing.name}`} poster={playing.poster ?? undefined}
                                    src={playing.src} style={{ objectFit: playing.fill ? "cover" : "contain" }} />
                            ) : <>{playing.poster && <img src={playing.poster} alt="" draggable={false} />}<VideoMark seconds={slide.seconds} /></>
                        ) : (
                            <>{slide.src && <img src={slide.src} alt={i === at ? slide.alt : ""} draggable={false} />}{slide.video && <VideoMark seconds={slide.seconds} />}</>
                        )}
                    </div>
                ))}
            </div>
            {alt && (
                <button type="button" className={cx("phone-alt", altOf === at && "open")} aria-expanded={altOf === at} onClick={() => setAltOf(altOf === at ? null : at)}
                    title="What people who can't see the picture hear">{altOf === at ? alt : "ALT"}</button>
            )}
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
