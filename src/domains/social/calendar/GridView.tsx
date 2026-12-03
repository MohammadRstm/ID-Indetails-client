import { Link } from "react-router";
import { loadFailed } from "@/api/queryState";
import Empty from "@/shared/components/Feedback/Empty";
import LoadError from "@/shared/components/Feedback/LoadError";
import Skeleton from "@/shared/components/Feedback/Skeleton";
import { fmtDate, fmtTime } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { POST_STATUS } from "../posts/postRules";
import { useLinksExpire } from "../useLinksExpire";
import { useSocialGrid, type GridPost } from "./calendarApi";

/**
 * The Instagram profile as it will look, three squares across: the posts still to come first (marked with their
 * status and day), then the ones already out. A square opens its post.
 */
export default function GridView() {
    const query = useSocialGrid();
    const imageFailed = useLinksExpire(query.data?.linksExpireAt, query.refetch);
    const data = query.data;
    if (loadFailed(query)) return <LoadError error={query.error} retry={() => query.refetch()} what="the grid" />;
    if (!data) {
        return (
            <ul className="scal-squares" aria-busy="true" aria-label="Loading">
                {[0, 1, 2, 3, 4, 5].map((i) => <li key={i}><Skeleton width="100%" height="100%" style={{ borderRadius: 0 }} /></li>)}
            </ul>
        );
    }
    const none = data.upcoming.length === 0 && data.published.length === 0;
    return (
        <div className="scal-grid-view">
            <h2 className="scal-grid-head">{data.accountName ?? "No Instagram account is connected."}</h2>
            {none ? (
                <Empty art="projects" title="Nothing on the grid yet" text="Posts for Instagram's feed show here once they are waiting, scheduled or out." />
            ) : (
                <ul className="scal-squares" aria-label="Instagram grid">
                    {data.upcoming.map((post) => <Square key={post.id} post={post} upcoming onImageFailed={imageFailed} />)}
                    {data.published.map((post) => <Square key={post.id} post={post} onImageFailed={imageFailed} />)}
                </ul>
            )}
        </div>
    );
}

function Square({ post, upcoming, onImageFailed }: { post: GridPost; upcoming?: boolean; onImageFailed: () => void }) {
    const status = POST_STATUS[post.status];
    const text = post.caption.trim() || "No text";
    const when = `${fmtDate(post.at)}, ${fmtTime(post.at)}`;
    return (
        <li>
            <Link className="scal-sq" to={`/social/posts/${post.id}`} aria-label={upcoming ? `${status.label} for ${when}: ${text}` : text}>
                {post.thumbnailUrl ? <img src={post.thumbnailUrl} alt="" loading="lazy" onError={onImageFailed} /> : <Icon name="file" />}
                {upcoming && <span className="scal-sq-tag badge badge-new" aria-hidden="true"><Icon name={status.icon} />{status.label} · {when}</span>}
            </Link>
        </li>
    );
}
