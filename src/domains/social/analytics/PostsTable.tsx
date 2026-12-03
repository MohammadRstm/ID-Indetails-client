import { useRef, useState } from "react";
import { Link } from "react-router";
import Pager from "@/shared/components/Data-Tables/Pager";
import Panel from "@/shared/components/Data/Panel";
import { fmtDate } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { whereOf } from "../posts/postRules";
import type { PostFiguresRow } from "./analyticsApi";
import { fmtFigure } from "./figures";

const PAGE_SIZE = 25;

/** Every place that went out in the span with its latest figures. A place whose figures haven't been read says so across them. */
export default function PostsTable({ rows }: { rows: PostFiguresRow[] }) {
    const [page, setPage] = useState(1);
    const top = useRef<HTMLDivElement>(null);
    const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    return (
        <Panel title="All posts" sub="Each place a post went out in this period, with its latest figures. A dash means the platform didn't give that figure.">
            <div ref={top} />
            {rows.length === 0 ? (
                <p className="muted">Nothing went out in this period.</p>
            ) : (
                <div className="tbl-wrap">
                    <table className="tbl tbl-min">
                        <thead>
                            <tr>
                                <th>Day</th><th>Where</th><th>Post</th>
                                <th className="r">Reach</th><th className="r">Views</th><th className="r">Likes</th><th className="r">Comments</th>
                                <th className="r">Shares</th><th className="r">Saves</th><th className="r">Interactions</th>
                                <th><span className="sr-only">On the platform</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {shown.map((row) => <Row key={row.targetId} row={row} />)}
                        </tbody>
                    </table>
                </div>
            )}
            <Pager page={page} pageSize={PAGE_SIZE} total={rows.length} onPage={setPage} anchor={top} />
        </Panel>
    );
}

function Row({ row }: { row: PostFiguresRow }) {
    const f = row.figures;
    const where = whereOf(row.platform, row.placement);
    return (
        <tr>
            <td className="nowrap">{fmtDate(row.day)}</td>
            <td className="nowrap">{where}</td>
            <td><Link className="link sa-caption" to={`/social/posts/${row.postId}`}>{row.caption.trim() ? row.caption : "No text"}</Link></td>
            {f ? (
                <>
                    <td className="r">{fmtFigure(f.reach)}</td>
                    <td className="r">{fmtFigure(f.views)}</td>
                    <td className="r">{fmtFigure(f.likes)}</td>
                    <td className="r">{fmtFigure(f.comments)}</td>
                    <td className="r">{fmtFigure(f.shares)}</td>
                    <td className="r">{fmtFigure(f.saves)}</td>
                    <td className="r">{fmtFigure(f.interactions)}</td>
                </>
            ) : <td colSpan={7} className="muted">Not read yet</td>}
            <td>
                {row.permalink && (
                    <a className="icon-btn" href={row.permalink} target="_blank" rel="noopener noreferrer" aria-label={`Open the ${where} on ${row.platform === "facebook" ? "Facebook" : "Instagram"}`}>
                        <Icon name="external" />
                    </a>
                )}
            </td>
        </tr>
    );
}
