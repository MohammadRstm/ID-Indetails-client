import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import Modal from "@/shared/components/Overlays/Modal";
import Icon from "@/shared/icons/Icon";
import { useDeleteRender, type SocialPost } from "../postsApi";
import { SHAPE_WORD, type Shape } from "./editorRules";

type Props = { post: SocialPost; mediaId: number; name: string; shape: Shape; onClose: () => void };

/** Asks before an edit is dropped: the picture is then fitted automatically for that shape again, and what was edited is lost. */
export default function UndoEditWindow({ post, mediaId, name, shape, onClose }: Props) {
    const remove = useDeleteRender(post.id);
    const word = SHAPE_WORD[shape];

    async function submit() {
        try {
            const saved = await remove.mutateAsync({ mediaId, shape });
            const waits = post.status === "scheduled" && saved.status === "awaiting_approval";
            toast({ text: waits ? "Edit removed. The post waits for approval again." : "Edit removed", sub: `The picture is fitted automatically for the ${word}.`, icon: "checkCircle" });
            onClose();
        } catch {
            // the answer is shown in the window
        }
    }

    return (
        <Modal title="Use the automatic fit?" onClose={onClose}
            foot={
                <>
                    <div className="grow">{remove.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={remove.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Keep my edit</button>
                    <button type="button" className="btn btn-danger" disabled={remove.isPending} onClick={() => void submit()}>Use the automatic fit</button>
                </>
            }>
            <p>{name} goes back to being fitted automatically for the {word}. What you edited in it is lost, and this can't be undone.</p>
        </Modal>
    );
}
