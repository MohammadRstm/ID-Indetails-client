import { useState, type ReactNode } from "react";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import Icon from "@/shared/icons/Icon";
import { ReturnWindow, ScheduleWindow, SubmitWindow, WithdrawWindow } from "./ApprovalWindows";
import { DeletePostWindow, PublishWindow } from "./PostWindows";
import { useSchedulePost, useWithdrawPost, type SocialPost } from "./postsApi";

type Step = { kind: "publish" | "submit" | "schedule"; post: SocialPost };

type Props = {
    post: SocialPost;
    /** Saves what is on the form first. The post as saved, or null when it was refused. Without it the post is taken as it is. */
    prepare?: () => Promise<SocialPost | null>;
    /** When a post can't go out yet: told the post with its problems. Without it they are listed here. */
    onHeld?: (post: SocialPost) => void;
    /** A day to start the date from when the post has no time yet (the calendar's "+"). */
    startDay?: string | null;
    onDeleted: () => void;
    /** Said beside the buttons. */
    note?: ReactNode;
    /** Buttons that come before the post's own, such as the form's Save draft. */
    children?: ReactNode;
};

/**
 * What the caller may do with a post, one button for each of its `can…` flags: send it for approval, set or change its
 * time, publish it now, send it back, move it back to drafts, or remove it. The client works none of it out: the post
 * says what is allowed, and the API checks it again.
 */
export default function PostActions({ post, prepare, onHeld, startDay, onDeleted, note, children }: Props) {
    const [step, setStep] = useState<Step | null>(null);
    const [returning, setReturning] = useState(false);
    const [withdrawing, setWithdrawing] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [held, setHeld] = useState<SocialPost | null>(null);
    const withdraw = useWithdrawPost(post.id);
    const approve = useSchedulePost(post.id);
    // a post Proton scheduled waits for someone who publishes (S11): approving keeps its time, or asks for a new one once it is near or past
    const needsApproval = post.status === "scheduled" && post.scheduledWithNotice && post.canSchedule;

    function approveIt() {
        if (post.scheduledAt && new Date(post.scheduledAt).getTime() > Date.now() + 2 * 60_000) {
            approve.mutate(post.scheduledAt, { onSuccess: () => toast({ text: "Approved", sub: "It goes out at its time.", icon: "checkCircle" }) });
        } else void begin("schedule");
    }

    /** Saves the form if it has changes, and goes on to the window only when the post can go out. */
    async function begin(kind: Step["kind"]) {
        setHeld(null);
        const current = prepare ? await prepare() : post;
        if (!current) return;
        if (current.problems.length > 0) {
            if (onHeld) onHeld(current);
            else setHeld(current);
            return;
        }
        setStep({ kind, post: current });
    }

    function back() {
        // a scheduled post asks first: it won't go out at its time
        if (post.status === "scheduled") return setWithdrawing(true);
        withdraw.mutate(undefined, { onSuccess: () => toast({ text: "Back in drafts", icon: "edit" }) });
    }

    const close = () => setStep(null);
    return (
        <>
            {post.canDelete && <button type="button" className="btn btn-danger" onClick={() => setDeleting(true)}><Icon name="trash" />Delete</button>}
            <span className="grow">{note}</span>
            {children}
            {post.canWithdraw && <button type="button" className="btn" disabled={withdraw.isPending} onClick={back}><Icon name="edit" />Back to drafts</button>}
            {post.canReturn && <button type="button" className="btn" onClick={() => setReturning(true)}><Icon name="chat" />Send back</button>}
            {post.canSchedule && (
                <button type="button" className="btn" onClick={() => void begin("schedule")}>
                    <Icon name="calendar" />{post.status === "scheduled" ? "Change time" : "Schedule"}
                </button>
            )}
            {post.canSubmit && (
                <button type="button" className={post.canPublish ? "btn" : "btn btn-primary"} onClick={() => void begin("submit")}><Icon name="clock" />Send for approval</button>
            )}
            {post.canPublish && <button type="button" className={needsApproval ? "btn" : "btn btn-primary"} onClick={() => void begin("publish")}><Icon name="send" />Publish now</button>}
            {needsApproval && <button type="button" className="btn btn-primary" disabled={approve.isPending} onClick={approveIt}><Icon name="checkCircle" />Approve</button>}
            {approve.error != null && <div className="err post-actions-err" role="alert"><Icon name="alert" /><ErrorMessage error={approve.error} /></div>}
            {withdraw.error != null && <div className="err post-actions-err" role="alert"><Icon name="alert" /><ErrorMessage error={withdraw.error} /></div>}
            {held && held.problems.length > 0 && (
                <div className="err post-actions-err" role="alert">
                    <Icon name="alert" />
                    <span>It can't go out yet:</span>
                    <ul>{held.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
                </div>
            )}
            {step?.kind === "publish" && <PublishWindow post={step.post} onClose={close} />}
            {step?.kind === "submit" && <SubmitWindow post={step.post} startDay={startDay} onClose={close} />}
            {step?.kind === "schedule" && <ScheduleWindow post={step.post} startDay={startDay} onClose={close} />}
            {returning && <ReturnWindow post={post} onClose={() => setReturning(false)} />}
            {withdrawing && <WithdrawWindow post={post} onClose={() => setWithdrawing(false)} />}
            {deleting && <DeletePostWindow id={post.id} onClose={() => setDeleting(false)} onDeleted={onDeleted} />}
        </>
    );
}
