import { fmtClock } from "@/shared/format/clock";
import Icon from "@/shared/icons/Icon";

/** The small mark laid on a video's thumbnail: a play sign and its length as m:ss. */
export default function VideoMark({ seconds }: { seconds: number | null }) {
    return (
        <span className="video-mark" title="Video">
            <Icon name="play" />
            {seconds != null && <span>{fmtClock(seconds)}</span>}
        </span>
    );
}
