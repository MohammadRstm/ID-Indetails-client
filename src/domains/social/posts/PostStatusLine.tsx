import { statusLineOf } from "./postRules";
import type { SocialPost } from "./postsApi";

/** Where a post stands, in words: awaiting approval, scheduled for a time, or the time asked for. Nothing for a post with nothing to add. */
export default function PostStatusLine({ post }: { post: SocialPost }) {
    const line = statusLineOf(post);
    return line ? <p className="post-status">{line}</p> : null;
}
