import type { DragEvent } from "react";
import { Link } from "react-router";
import { fmtMinutes } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { POST_STATUS, PLACEMENT_WORD, PLATFORM_NAME, minutesOfTime } from "../posts/postRules";
import { PlatformLogo } from "../PlatformLogo";
import type { CalendarPost } from "./calendarApi";

type Props = {
    item: CalendarPost;
    onMove: (item: CalendarPost) => void;
    onDragStart: (item: CalendarPost) => void;
    onDragEnd: () => void;
    onImageFailed: () => void;
};

/**
 * A post on the calendar: its time, where it goes, its status in words and an icon, the start of its text and a
 * thumbnail when it has one. It opens the post. Someone who may give it another time can drag it to a day, or press
 * Move, which works on a phone and from the keyboard.
 */
export default function CalendarChip({ item, onMove, onDragStart, onDragEnd, onImageFailed }: Props) {
    const status = POST_STATUS[item.status];
    const text = item.caption.trim() || "No text";
    const start = (e: DragEvent) => {
        e.dataTransfer?.setData("text/plain", String(item.id));
        if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        onDragStart(item);
    };

    return (
        <div className={cx("scal-item", `st-${item.status}`)}>
            <Link className="scal-chip" to={`/social/posts/${item.id}`} draggable={item.canMove} onDragStart={item.canMove ? start : undefined} onDragEnd={onDragEnd}>
                {item.thumbnailUrl && <img className="scal-thumb" src={item.thumbnailUrl} alt="" loading="lazy" onError={onImageFailed} />}
                <span className="t">{fmtMinutes(minutesOfTime(item.time))}</span>
                <span className="scal-st" title={status.label}><Icon name={status.icon} /><span className="scal-st-word">{status.label}</span></span>
                <span className="scal-plats">
                    {item.targets.map((t, i) => (
                        <span key={i} className="scal-plat">
                            <span aria-hidden="true"><PlatformLogo platform={t.platform} size={14} />{t.placement === "story" ? " story" : t.placement === "reel" ? " reel" : ""}</span>
                            <span className="sr-only">{`${PLATFORM_NAME[t.platform]} ${PLACEMENT_WORD[t.placement]}`}</span>
                        </span>
                    ))}
                </span>
                <span className="scal-cap">{text}</span>
            </Link>
            {item.canMove && (
                <button type="button" className="scal-move" aria-label={`Move post: ${text.slice(0, 40)}`} title="Move" onClick={() => onMove(item)}>
                    <Icon name="calendar" />
                </button>
            )}
        </div>
    );
}
