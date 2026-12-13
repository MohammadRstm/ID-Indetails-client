import { Link } from "react-router";
import Icon from "@/shared/icons/Icon";
import { fmtDate } from "@/shared/format/time";
import { cx } from "@/shared/utils/cx";
import { Where } from "../PlatformLogo";
import type { PostCard, Standing } from "./analyticsApi";
import { fmtFigure, fmtRate, fmtTimes, FORMAT_NAME, posts, STANDING } from "./figures";

/** How a post did against what posts like it usually reach at its age, as the API judged it. */
export function StandingChip({ standing, againstUsual, usualSample }: { standing: Standing; againstUsual?: number | null; usualSample?: number }) {
    const { label, hint } = STANDING[standing];
    const from = usualSample ? ` Compared with ${posts(usualSample)} of the same format.` : "";
    return (
        <span className={cx("badge", `sa-standing-${standing}`)} title={hint + from}>
            {againstUsual != null && <strong>{fmtTimes(againstUsual)}</strong>}
            {label}
        </span>
    );
}

/** It ran as an ad, so its reach includes paid and it is left out of every comparison. */
export function BoostedMark() {
    return <span className="badge badge-hold" title="This post ran as an ad: its reach includes paid, so it is left out of comparisons."><Icon name="trendUp" />Boosted</span>;
}

/** One place a post went out: its picture, where it went, what it reached and how that compares. Opens the post. */
export default function PostCardView({ card, onImageFailed, title }: { card: PostCard; onImageFailed: () => void; title?: string }) {
    const f = card.figures;
    return (
        <Link className="sa-post" to={`/social/posts/${card.postId}`} aria-label={`${title ? `${title}: ` : ""}${card.caption.trim() || "No text"}`}>
            <span className="sa-post-pic">
                {card.thumbnailUrl ? <img src={card.thumbnailUrl} alt="" loading="lazy" onError={onImageFailed} /> : <Icon name="file" />}
            </span>
            <span className="sa-post-body">
                {title && <span className="sa-post-title">{title}</span>}
                <span className="sa-post-meta muted">
                    <Where platform={card.platform} placement={card.placement} size={14} />
                    <span>· {FORMAT_NAME[card.format]} · {fmtDate(card.day)}</span>
                </span>
                <span className="sa-post-text">{card.caption.trim() ? card.caption : <span className="muted">No text</span>}</span>
                {f ? (
                    <span className="sa-post-figures">
                        <span><strong>{fmtFigure(f.reach)}</strong> reach</span>
                        <span><strong>{fmtRate(card.interactionRate)}</strong> interaction rate</span>
                        <span className="muted">{fmtFigure(f.interactions)} interactions</span>
                    </span>
                ) : <span className="muted">Not read yet</span>}
                <span className="row wrap" style={{ gap: 6 }}>
                    {card.boosted ? <BoostedMark /> : <StandingChip standing={card.standing} againstUsual={card.againstUsual} usualSample={card.usualSample} />}
                    {card.pillar && <span className="badge">{card.pillar}</span>}
                </span>
            </span>
        </Link>
    );
}
