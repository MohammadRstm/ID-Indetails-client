import { Link } from "react-router";
import Panel from "@/shared/components/Data/Panel";
import Icon from "@/shared/icons/Icon";
import { Where } from "../PlatformLogo";
import type { PostFiguresRow } from "./analyticsApi";
import { fmtFigure } from "./figures";

/** The posts people did most with, best first, as the API ranked them. A row opens the post. */
export default function TopPosts({ rows, onImageFailed }: { rows: PostFiguresRow[]; onImageFailed: () => void }) {
    if (rows.length === 0) return null;
    return (
        <Panel title="Top posts" sub="The ones people did most with: likes, comments, shares and saves together.">
            <ol className="post-list" aria-label="Top posts">
                {rows.map((row) => (
                    <li key={row.targetId}>
                        <Link className="post-row" to={`/social/posts/${row.postId}`}>
                            <span className="post-thumb">
                                {row.thumbnailUrl ? <img src={row.thumbnailUrl} alt="" loading="lazy" onError={onImageFailed} /> : <Icon name="file" />}
                            </span>
                            <span className="post-main">
                                <span className="post-text">{row.caption.trim() ? row.caption : <span className="muted">No text</span>}</span>
                                <span className="post-meta muted"><Where platform={row.platform} placement={row.placement} /></span>
                            </span>
                            <span className="sa-top-figures">
                                {row.figures ? (
                                    <>
                                        <span><strong>{fmtFigure(row.figures.interactions)}</strong> interactions</span>
                                        <span className="muted">{fmtFigure(row.figures.reach)} reach · {fmtFigure(row.figures.views)} views</span>
                                    </>
                                ) : <span className="muted">Not read yet</span>}
                            </span>
                        </Link>
                    </li>
                ))}
            </ol>
        </Panel>
    );
}
