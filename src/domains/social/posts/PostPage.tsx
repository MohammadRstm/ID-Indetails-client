import { useParams } from "react-router";
import { isStatus } from "@/api/errors";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { MissingRecord } from "@/app/pages/NotFound";
import PostComposer from "./PostComposer";
import PostView from "./PostView";
import { usePost } from "./postsApi";

/**
 * A post: /social/posts/new writes one, and /social/posts/:id shows one. One the caller may change (`canEdit`: a draft,
 * a failed post, or one waiting or scheduled, for someone who writes posts) is on the form; any other is read-only,
 * with where it went. Either way the buttons follow what the post says the caller may do.
 */
export default function PostPage() {
    const { id } = useParams();
    return id === undefined ? <PostComposer key="new" post={null} /> : <SavedPost id={Number(id)} />;
}

function SavedPost({ id }: { id: number }) {
    const valid = Number.isInteger(id) && id > 0;
    const query = usePost(valid ? id : null);
    if (!valid || isStatus(query.error, 404)) return <MissingRecord title="Post not found" to="/social/posts" back="Back to posts" />;
    // a failed refresh keeps the post on screen; only a load with nothing to show stops here
    if (query.isError && !query.data) return <div className="page"><LoadError error={query.error} retry={() => query.refetch()} what="the post" /></div>;
    if (!query.data) return <div className="page" aria-busy="true"><SkeletonLines lines={8} /></div>;
    // a fresh form per post: what was typed belongs to the post it was typed on
    return query.data.canEdit ? <PostComposer key={query.data.id} post={query.data} /> : <PostView post={query.data} />;
}
