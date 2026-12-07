import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import Modal from "@/shared/components/Overlays/Modal";
import Icon from "@/shared/icons/Icon";
import { whereOf } from "./postRules";
import { useDeletePost, usePublishPost, type SocialPost } from "./postsApi";

/** Names where the post goes and asks once more before it is sent: once it is out it can't be changed here. */
export function PublishWindow({ post, onClose }: { post: SocialPost; onClose: () => void }) {
    const publish = usePublishPost(post.id);
    const where = post.targets.map((t) => whereOf(t.platform, t.placement));

    async function submit() {
        try {
            await publish.mutateAsync();
            toast({ text: "The post is going out", icon: "send" });
            onClose();
        } catch {
            // the answer is shown in the window
        }
    }

    return (
        <Modal title="Publish now?" onClose={onClose}
            foot={
                <>
                    <div className="grow">{publish.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={publish.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Not yet</button>
                    <button type="button" className="btn btn-primary" disabled={publish.isPending} onClick={() => void submit()}>Publish now</button>
                </>
            }>
            <p>This goes out now to: {where.join(", ")}. Once it is out it can't be changed here, and Instagram posts can't be deleted from Hourline.</p>
        </Modal>
    );
}

/** Asks before a draft or a failed post is removed. */
export function DeletePostWindow({ id, onClose, onDeleted }: { id: number; onClose: () => void; onDeleted: () => void }) {
    const remove = useDeletePost(id);

    async function submit() {
        try {
            await remove.mutateAsync();
            toast({ text: "Post deleted", icon: "trash" });
            onDeleted();
        } catch {
            // the answer is shown in the window
        }
    }

    return (
        <Modal title="Delete this post?" onClose={onClose}
            foot={
                <>
                    <div className="grow">{remove.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={remove.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Keep it</button>
                    <button type="button" className="btn btn-danger" disabled={remove.isPending} onClick={() => void submit()}>Delete</button>
                </>
            }>
            <p>The post is removed for everyone. Its pictures stay in the library. This can't be undone.</p>
        </Modal>
    );
}
