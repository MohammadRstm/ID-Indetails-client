import { useRef, useState } from "react";
import { toApiError } from "@/api/errors";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import CharCount from "@/shared/components/Forms/CharCount";
import { FieldError } from "@/shared/components/Forms/Field";
import Modal from "@/shared/components/Overlays/Modal";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import { fmtClock } from "@/shared/format/clock";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { useSocialSettings } from "../../socialApi";
import { useRemoveVideoCut, useSaveVideoCut, type SocialPost, type SocialPostLimits, type SocialPostMedia } from "../postsApi";
import { bodyOfCut, formOf, kept, numberOf, takenBy, tenth, type CutForm } from "./videoCutRules";

type Props = {
    post: SocialPost;
    /** The post's video. */
    media: SocialPostMedia;
    limits: SocialPostLimits;
    onClose: () => void;
};

const FIELDS = ["start", "end", "coverAt", "title", "logo"];

/**
 * Cuts a post's video for a reel or a story (social:manage): the part kept, whether it fills the 9:16 frame or sits whole
 * on a black ground, the moment used as its cover, a title and the company's logo. Saving makes nothing at once: the post
 * comes back with its video being made ready. The API checks every part of the cut; the window only avoids what can't work.
 */
export default function VideoCutWindow({ post, media, limits, onClose }: Props) {
    const total = media.durationSeconds ?? media.video?.seconds ?? 0;
    const player = useRef<HTMLVideoElement>(null);
    const save = useSaveVideoCut(post.id);
    const remove = useRemoveVideoCut(post.id);
    const errors = useFormErrors();
    const settings = useSocialSettings().data;
    const hasLogo = settings?.logo != null;
    const [form, setForm] = useState<CutForm>(() => formOf(media.video?.cut));
    const [coverNote, setCoverNote] = useState<string | null>(null);

    const { start, end, length } = kept(form, total);
    const startOk = Number.isFinite(start) && start >= 0;
    const endOk = Number.isFinite(end);
    const tooShort = startOk && endOk && length < limits.minVideoSeconds;
    const blocked = !startOk || !endOk || !(end > start) || tooShort;
    const titleLong = form.title.trim().length > limits.videoTitle;
    const cover = numberOf(form.coverAt);

    const problems = {
        start: startOk ? undefined : "Enter where the cut starts, in seconds.",
        end: !endOk ? "Enter where the cut ends, in seconds, or leave it empty to keep it to the end."
            : startOk && !(end > start) ? "The cut has to end after it starts."
                : tooShort ? `A cut has to be at least ${limits.minVideoSeconds} seconds long.` : undefined,
        title: titleLong ? `The title can be at most ${limits.videoTitle} characters.` : undefined,
    };
    // the API's own refusal, by the part of the cut it is about
    const refused = save.error != null ? toApiError(save.error).fieldErrors : {};
    const unplaced = save.error != null && Object.keys(refused).every((k) => !FIELDS.includes(k));
    // Save is off for a start and an end that can't work, so they say why at once rather than after the field is left
    const shown = (field: "start" | "end" | "title") => (field === "title" ? errors.show(field, problems[field]) : problems[field]) ?? refused[field];

    // an edit takes the API's refusal off the screen: it was about what was sent before
    const edit = (change: Partial<CutForm>) => {
        setForm((f) => ({ ...f, ...change }));
        setCoverNote(null);
        if (save.error) save.reset();
    };
    const moment = () => tenth(player.current?.currentTime ?? 0);

    function coverHere() {
        const at = tenth(moment() - (startOk ? start : 0));
        if (!startOk || at < 0 || at > length) {
            setCoverNote("The player is at a moment outside the part kept. Move it inside the part kept first.");
            return;
        }
        edit({ coverAt: String(at) });
    }

    async function submit() {
        if (blocked || titleLong) return errors.tried();
        try {
            await save.mutateAsync({ mediaId: media.id, cut: bodyOfCut(form) });
            toast({ text: "Cut saved", sub: "The video is being made ready.", icon: "checkCircle" });
            onClose();
        } catch {
            // the API's answer is shown in the window
        }
    }

    async function dropCut() {
        try {
            await remove.mutateAsync(media.id);
            toast({ text: "Cut removed", icon: "checkCircle" });
            onClose();
        } catch {
            // the API's answer is shown in the window
        }
    }

    const places = takenBy(post.targets, limits);
    const foot = (
        <>
            {media.video?.cut && <button type="button" className="btn" disabled={remove.isPending || save.isPending} onClick={() => void dropCut()}>Remove the cut</button>}
            <div className="grow">
                {remove.error != null && <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={remove.error} /></span>}
                {save.error != null && unplaced && <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={save.error} /></span>}
            </div>
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="button" className="btn btn-primary" disabled={save.isPending || remove.isPending || blocked} onClick={() => void submit()}>Save cut</button>
        </>
    );

    return (
        <Modal title="Cut video" sub={media.name} size="lg" onClose={onClose} foot={foot}>
            <div className="cut-view">
                <div className={cx("cut-frame", form.fill ? "fill" : "fit")} data-testid="cut-frame">
                    {media.workingUrl
                        ? <video ref={player} controls preload="metadata" playsInline poster={media.thumbnailUrl ?? undefined} src={media.workingUrl} aria-label={`${media.name}, as it will be framed`} />
                        : <span className="muted">No preview is available.</span>}
                </div>
                <div className="cut-form">
                    <fieldset className="field">
                        <legend className="label">The part kept</legend>
                        <div className="cut-times">
                            <div>
                                <label className="label" htmlFor="cut-start">Start (seconds)</label>
                                <div className="cut-time">
                                    <input id="cut-start" className="input" type="number" inputMode="decimal" step="0.1" min="0" value={form.start}
                                        onChange={(e) => edit({ start: e.target.value })} />
                                    <span className="muted">{startOk ? fmtClock(start) : "-"}</span>
                                    <button type="button" className="btn btn-sm" aria-label="Use the current moment as the start" onClick={() => edit({ start: String(moment()) })}>Use the current moment</button>
                                </div>
                                <FieldError message={shown("start")} />
                            </div>
                            <div>
                                <label className="label" htmlFor="cut-end">End (seconds)</label>
                                <div className="cut-time">
                                    <input id="cut-end" className="input" type="number" inputMode="decimal" step="0.1" min="0" value={form.end} placeholder="To the end"
                                        onChange={(e) => edit({ end: e.target.value })} />
                                    <span className="muted">{endOk ? fmtClock(end) : "-"}</span>
                                    <button type="button" className="btn btn-sm" aria-label="Use the current moment as the end" onClick={() => edit({ end: String(moment()) })}>Use the current moment</button>
                                    {form.end !== "" && <button type="button" className="btn btn-sm btn-quiet" aria-label="Keep it to the end" onClick={() => edit({ end: "" })}>To the end</button>}
                                </div>
                                <FieldError message={shown("end")} />
                            </div>
                        </div>
                        <p className="hint" aria-live="polite">
                            {startOk && endOk && end > start ? <>The cut plays <strong>{fmtClock(length)}</strong> of the whole video's {fmtClock(total)}.</> : <>The whole video is {fmtClock(total)}.</>}
                            {places.length > 0 && <> Longest a place takes: {places.map((p) => `${p.where} ${fmtClock(p.seconds)}`).join(", ")}.</>}
                        </p>
                    </fieldset>

                    <fieldset className="field">
                        <legend className="label">Framing</legend>
                        <label className="cut-choice">
                            <input type="radio" name="cut-fill" checked={form.fill} onChange={() => edit({ fill: true })} />
                            <span>Fill the frame (crops the sides)</span>
                        </label>
                        <label className="cut-choice">
                            <input type="radio" name="cut-fill" checked={!form.fill} onChange={() => edit({ fill: false })} />
                            <span>Keep the whole picture (black bars)</span>
                        </label>
                    </fieldset>

                    <div className="field">
                        <span className="label">Cover</span>
                        <div className="row wrap">
                            <button type="button" className="btn btn-sm" onClick={coverHere}>Use the current moment as the cover</button>
                            {cover != null && Number.isFinite(cover) ? (
                                <>
                                    <span>Cover at <strong>{fmtClock(cover)}</strong> into the cut</span>
                                    <button type="button" className="btn btn-sm btn-quiet" onClick={() => edit({ coverAt: "" })}>Clear the cover</button>
                                </>
                            ) : <span className="muted">No cover chosen</span>}
                        </div>
                        {coverNote && <div className="err" role="alert"><Icon name="alert" /><span>{coverNote}</span></div>}
                        <FieldError message={refused.coverAt} />
                        <div className="hint">Instagram uses it as the reel's cover. Facebook picks its own.</div>
                    </div>

                    <div className="field">
                        <label className="label" htmlFor="cut-title">Title</label>
                        <input id="cut-title" className="input" value={form.title} autoComplete="off" placeholder="Optional"
                            onChange={(e) => edit({ title: e.target.value })} onBlur={errors.touch("title")} />
                        <CharCount length={form.title.trim().length} max={limits.videoTitle} />
                        <FieldError message={shown("title")} />
                        <div className="hint">Shown over the first 4 seconds. Arabic and Hebrew can't be drawn yet: put those words in the caption.</div>
                    </div>

                    <div className="field">
                        <label className="cut-choice">
                            <input type="checkbox" checked={form.logo} disabled={!hasLogo && !form.logo} onChange={(e) => edit({ logo: e.target.checked })} />
                            <span>Show the company's logo</span>
                        </label>
                        {settings && !hasLogo && <div className="hint">The company has no logo yet. Choose one in Settings first.</div>}
                        <FieldError message={refused.logo} />
                    </div>
                </div>
            </div>
        </Modal>
    );
}
