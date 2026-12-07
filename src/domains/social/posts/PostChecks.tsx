import { forwardRef } from "react";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";

type Props = {
    /** What the API found at the last save; null for a post that hasn't been saved yet. */
    problems: string[] | null;
    warnings: string[];
    /** There are changes since that save: what is shown is from before them. */
    stale: boolean;
};

/**
 * The API's checks on the saved post, in its own words: what stands in the way of it going out, and what is only
 * worth a look. They are from the last save, so with unsaved changes they say so.
 */
const PostChecks = forwardRef<HTMLDivElement, Props>(function PostChecks({ problems, warnings, stale }, ref) {
    return (
        <div ref={ref} className={cx("post-checks", stale && "stale")} tabIndex={-1}>
            {problems == null ? (
                <p className="muted">Save the draft to check it.</p>
            ) : (
                <>
                    {problems.length > 0 && (
                        <section className="post-problems" aria-label="Before this can go out">
                            <h3><Icon name="alert" />Before this can go out</h3>
                            <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
                        </section>
                    )}
                    {warnings.length > 0 && (
                        <section className="post-warnings" aria-label="Worth a look">
                            <h3><Icon name="info" />Worth a look</h3>
                            <ul>{warnings.map((w) => <li key={w}>{w}</li>)}</ul>
                        </section>
                    )}
                    {problems.length === 0 && warnings.length === 0 && <p className="muted">No problems found.</p>}
                    {stale && <p className="muted post-stale">Save to check again.</p>}
                </>
            )}
        </div>
    );
});

export default PostChecks;
