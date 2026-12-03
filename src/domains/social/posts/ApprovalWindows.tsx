import { useState } from "react";
import { toApiError } from "@/api/errors";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import CharCount from "@/shared/components/Forms/CharCount";
import DateInput from "@/shared/components/Forms/DateInput";
import { FieldError } from "@/shared/components/Forms/Field";
import TimeField from "@/shared/components/Forms/TimeField";
import Modal from "@/shared/components/Overlays/Modal";
import Icon from "@/shared/icons/Icon";
import { instantOf, whenOf, whenText } from "./postRules";
import { useReturnPost, useSchedulePost, useSubmitPost, useWithdrawPost, type SocialPost } from "./postsApi";

/** A new time starts at this hour when only a day was chosen. */
const DEFAULT_MINUTES = 9 * 60;

/** The longest note a post can be sent back with. */
const NOTE_MAX = 500;

type WhenProps = {
    title: string;
    intro: string;
    confirm: string;
    /** A time is needed: otherwise it may be left empty, and then no time is sent. */
    required: boolean;
    /** The time it has now (asked for or set). */
    initial: string | null;
    /** A day to start from when it has no time yet. */
    startDay?: string | null;
    pending: boolean;
    error: unknown;
    onConfirm: (instant: string | null) => void;
    onClose: () => void;
};

/**
 * A date and a time, in the company's time zone, as the meetings take them: the instant sent is worked out from the
 * company day and time with the same conversion. The API says whether the time itself is acceptable (`scheduledAt`).
 */
export function WhenWindow({ title, intro, confirm, required, initial, startDay, pending, error, onConfirm, onClose }: WhenProps) {
    const start = initial ? whenOf(initial) : null;
    const [day, setDay] = useState(start?.day ?? startDay ?? "");
    const [minutes, setMinutes] = useState(start?.minutes ?? DEFAULT_MINUTES);
    const [tried, setTried] = useState(false);
    const refused = error != null ? toApiError(error) : null;
    const timeError = refused?.fieldErrors.scheduledAt;
    const missing = required && !day;

    function submit() {
        if (pending) return;
        if (missing) return setTried(true);
        onConfirm(day ? instantOf(day, minutes) : null);
    }

    return (
        <Modal title={title} onClose={onClose}
            foot={
                <>
                    <div className="grow">{error != null && !timeError ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={pending} onClick={submit}>{confirm}</button>
                </>
            }>
            <p>{intro}</p>
            <div className="grid g-2">
                <div className="field">
                    <label className={required ? "label required" : "label"} htmlFor="post-when-date">Date</label>
                    <DateInput id="post-when-date" className="input mono" value={day} onChange={setDay} />
                </div>
                <div className="field">
                    <span className="label">Time</span>
                    <TimeField value={minutes} label="Time" onChange={setMinutes} />
                </div>
            </div>
            <FieldError message={timeError ?? (tried && missing ? "Choose the date." : undefined)} />
            <p className="muted post-note">Times are in the company's time zone.</p>
        </Modal>
    );
}

/** Asks for the time the writer would like a post to go out, if any, and sends it for approval. */
export function SubmitWindow({ post, startDay, onClose }: { post: SocialPost; startDay?: string | null; onClose: () => void }) {
    const submit = useSubmitPost(post.id);
    return (
        <WhenWindow title="Send for approval" intro="When would you like it to go out? Optional" confirm="Send for approval" required={false}
            initial={post.scheduledAt} startDay={startDay} pending={submit.isPending} error={submit.error}
            onConfirm={(instant) => submit.mutate(instant, {
                onSuccess: () => { toast({ text: "Sent for approval", icon: "send" }); onClose(); },
            })}
            onClose={onClose} />
    );
}

/** Sets the time a post goes out, or gives a scheduled one another (social:publish). */
export function ScheduleWindow({ post, startDay, onClose }: { post: SocialPost; startDay?: string | null; onClose: () => void }) {
    const schedule = useSchedulePost(post.id);
    const changing = post.status === "scheduled";
    return (
        <WhenWindow title={changing ? "Change time" : "Schedule"} intro={changing ? "When should it go out instead?" : "When should it go out?"}
            confirm={changing ? "Change time" : "Schedule"} required
            initial={post.scheduledAt} startDay={startDay} pending={schedule.isPending} error={schedule.error}
            onConfirm={(instant) => schedule.mutate(instant!, {
                onSuccess: (saved) => {
                    toast({ text: changing ? "Time changed" : "Scheduled", sub: saved.scheduledAt ? whenText(saved.scheduledAt) : undefined, icon: "calendar" });
                    onClose();
                },
            })}
            onClose={onClose} />
    );
}

/** Sends a waiting post back to its writer, with a note of what to change. */
export function ReturnWindow({ post, onClose }: { post: SocialPost; onClose: () => void }) {
    const send = useReturnPost(post.id);
    const [note, setNote] = useState("");

    async function submit() {
        try {
            await send.mutateAsync(note);
            toast({ text: "Sent back", sub: "It is a draft again, and its writer is told.", icon: "edit" });
            onClose();
        } catch {
            // the answer is shown in the window
        }
    }

    return (
        <Modal title="Send back" onClose={onClose}
            foot={
                <>
                    <div className="grow">{send.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={send.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={send.isPending} onClick={() => void submit()}>Send back</button>
                </>
            }>
            <p>It becomes a draft again. Its writer gets your note.</p>
            <div className="field">
                <label className="label" htmlFor="post-return-note">Note</label>
                <textarea id="post-return-note" className="textarea" rows={4} maxLength={NOTE_MAX} value={note} placeholder="What to change. Optional"
                    onChange={(e) => setNote(e.target.value)} />
                <CharCount length={note.length} max={NOTE_MAX} />
            </div>
        </Modal>
    );
}

/** Asks before a scheduled post goes back to drafts: it won't go out at its time. */
export function WithdrawWindow({ post, onClose }: { post: SocialPost; onClose: () => void }) {
    const withdraw = useWithdrawPost(post.id);

    async function submit() {
        try {
            await withdraw.mutateAsync();
            toast({ text: "Back in drafts", icon: "edit" });
            onClose();
        } catch {
            // the answer is shown in the window
        }
    }

    return (
        <Modal title="Back to drafts?" onClose={onClose}
            foot={
                <>
                    <div className="grow">{withdraw.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={withdraw.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Keep it scheduled</button>
                    <button type="button" className="btn btn-primary" disabled={withdraw.isPending} onClick={() => void submit()}>Back to drafts</button>
                </>
            }>
            <p>It won't go out at its time.</p>
        </Modal>
    );
}
