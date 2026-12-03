import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toApiError } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { Banner } from "@/shared/components/Data/Bits";
import Panel, { PageHead } from "@/shared/components/Data/Panel";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import CharCount from "@/shared/components/Forms/CharCount";
import { FieldError } from "@/shared/components/Forms/Field";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import PicturePicker from "./PicturePicker";
import PictureStrip from "./PictureStrip";
import PostChecks from "./PostChecks";
import PostOutcome from "./PostOutcome";
import PostPreview from "./PostPreview";
import { DeletePostWindow, PublishWindow } from "./PostWindows";
import TargetPicker from "./TargetPicker";
import { POST_STATUS, bodyOf, draftOf, emptyDraft, sameDraft, type Draft, type DraftPicture } from "./postRules";
import { usePost, usePostOptions, useSavePost, type SocialPost, type SocialPostOptions } from "./postsApi";
import type { SocialAsset } from "../library/libraryApi";

const MAX_TIMER_MS = 2 ** 31 - 1;

/** The parts of a post the API names when it refuses one. */
const FIELDS = ["caption", "pillar", "media", "targets"];

/** Writing a post: a new one, or a draft or failed post being changed (social:manage). */
export default function PostComposer({ post }: { post: SocialPost | null }) {
    const options = usePostOptions();
    if (loadFailed(options)) return <div className="page"><LoadError error={options.error} retry={() => options.refetch()} what="what a post can go to" /></div>;
    if (!options.data) return <div className="page" aria-busy="true"><SkeletonLines lines={8} /></div>;
    return <ComposerForm post={post} options={options.data} />;
}

function ComposerForm({ post, options }: { post: SocialPost | null; options: SocialPostOptions }) {
    const { limits } = options;
    const navigate = useNavigate();
    const canSend = usePermissions().has(P.SOCIAL_PUBLISH);
    const save = useSavePost(post?.id ?? null);
    const live = usePost(post?.id ?? null);
    const errors = useFormErrors();
    const [draft, setDraft] = useState<Draft>(() => (post ? draftOf(post) : emptyDraft));
    // what was last saved, as the form had it: the form is dirty when it differs
    const [baseline, setBaseline] = useState<Draft>(draft);
    const [picking, setPicking] = useState(false);
    const [confirming, setConfirming] = useState<SocialPost | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [held, setHeld] = useState(false);
    const checks = useRef<HTMLDivElement>(null);
    const dirty = !sameDraft(draft, baseline);

    // thumbnail links are short-lived: the post is asked again when they have run out, or when a picture fails to load, once
    const expires = post?.linksExpireAt;
    const retried = useRef<string | undefined>(undefined);
    const reload = useEffectEvent(() => { void live.refetch(); });
    useEffect(() => {
        if (!expires) return;
        const timer = setTimeout(reload, Math.min(MAX_TIMER_MS, Math.max(0, new Date(expires).getTime() - Date.now())));
        return () => clearTimeout(timer);
    }, [expires]);
    const imageFailed = () => {
        if (retried.current === expires) return;
        retried.current = expires;
        void live.refetch();
    };
    const thumbnailOf = (p: DraftPicture) => post?.media.find((m) => m.assetId === p.assetId)?.thumbnailUrl ?? p.thumbnailUrl;

    // the API's own refusal, by the part of the post it is about
    const refused = save.error != null ? toApiError(save.error).fieldErrors : {};
    const refusedFor = (field: string) => refused[field] ?? Object.entries(refused).find(([k]) => k.startsWith(`${field}[`) || k.startsWith(`${field}.`))?.[1];
    const unplaced = save.error != null && Object.keys(refused).every((k) => !FIELDS.includes(k.split(/[.[]/)[0]));

    const pillarLong = draft.pillar.trim().length > limits.pillar;
    const altLong = draft.pictures.some((p) => p.altText.length > limits.altText);

    // an edit takes the API's refusal off the screen: it was about what was sent before
    const edit = (change: Partial<Draft>) => {
        setDraft((d) => ({ ...d, ...change }));
        setHeld(false);
        if (save.error) save.reset();
    };

    function add(assets: SocialAsset[]) {
        const pictures: DraftPicture[] = assets.map((a) => ({ assetId: a.id, name: a.name, width: a.width, height: a.height, thumbnailUrl: a.thumbnailUrl, altText: "" }));
        edit({ pictures: [...draft.pictures, ...pictures] });
        setPicking(false);
    }

    /** Saves the post as it is on the form: a new one, or the whole post again. The saved post, or nothing when it was refused. */
    async function submit(): Promise<SocialPost | null> {
        if (pillarLong || altLong) {
            errors.tried();
            return null;
        }
        const sent = draft;
        try {
            const saved = await save.mutateAsync(bodyOf(sent));
            setBaseline(sent);
            toast({ text: "Draft saved", icon: "checkCircle" });
            // a first save gives the post its own address; the page there starts from what was just saved
            if (!post) navigate(`/social/posts/${saved.id}`, { replace: true });
            return saved;
        } catch {
            // the refusal is shown by its fields
            return null;
        }
    }

    async function publishNow() {
        const current = post && !dirty ? post : await submit();
        if (!current) return;
        // the API's checks decide: with a problem it doesn't go out, and the problems are shown
        if (current.problems.length > 0) {
            setHeld(true);
            checks.current?.scrollIntoView?.({ block: "center" });
            checks.current?.focus();
            return;
        }
        setConfirming(current);
    }

    return (
        <div className="page">
            <PageHead title={post ? "Edit post" : "New post"}
                crumbs={<><Link to="/social/posts">Posts</Link><Icon name="chevronRight" /><span>{post ? "Post" : "New post"}</span></>}
                sub={post ? <span className={POST_STATUS[post.status].badge}><Icon name={POST_STATUS[post.status].icon} />{POST_STATUS[post.status].label}</span> : "Write it, check how it looks, then save it as a draft."} />
            {!options.configured && (
                <div className="pc-note"><Banner tone="hold" icon="alert">Social media isn't connected yet, so posts can be written but not sent.</Banner></div>
            )}
            {post?.status === "failed" && <div className="pc-note"><PostOutcome post={post} canPublish={canSend} /></div>}
            <div className="post-edit">
                <Panel title="The post"
                    foot={
                        <>
                            {post && <button type="button" className="btn btn-danger" onClick={() => setDeleting(true)}><Icon name="trash" />Delete</button>}
                            <span className="grow">{dirty ? "Unsaved changes" : null}</span>
                            {!canSend && <span>Someone who publishes sends this out.</span>}
                            <button type="button" className="btn" disabled={save.isPending} onClick={() => void submit()}>Save draft</button>
                            {post?.canPublish && (
                                <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={() => void publishNow()}><Icon name="send" />Publish now</button>
                            )}
                        </>
                    }>
                    <div className="post-form">
                        <div className="field">
                            <label className="label" htmlFor="post-caption">Text</label>
                            <AutoGrowTextarea id="post-caption" className="textarea" minRows={5} maxRows={16} value={draft.caption} placeholder="What the post says"
                                onChange={(e) => edit({ caption: e.target.value })} />
                            <div className="char-count">{draft.caption.length.toLocaleString("en-US")} characters</div>
                            <FieldError message={refusedFor("caption")} />
                        </div>

                        <div className="field">
                            <label className="label" htmlFor="post-pillar">Kind of content</label>
                            <input id="post-pillar" className="input" list="post-pillars" value={draft.pillar} autoComplete="off" placeholder="Optional, e.g. Projects"
                                onChange={(e) => edit({ pillar: e.target.value })} onBlur={errors.touch("pillar")} />
                            <datalist id="post-pillars">{options.pillars.map((p) => <option key={p} value={p} />)}</datalist>
                            <CharCount length={draft.pillar.length} max={limits.pillar} />
                            <FieldError message={errors.show("pillar", pillarLong && `The kind of content can be at most ${limits.pillar} characters.`) ?? refusedFor("pillar")} />
                        </div>

                        <div className="field">
                            <div className="row">
                                <span className="label grow">Pictures</span>
                                <span className="muted">{draft.pictures.length} / {limits.pictures}</span>
                                <button type="button" className="btn btn-sm" disabled={draft.pictures.length >= limits.pictures} onClick={() => setPicking(true)}><Icon name="plus" />Add pictures</button>
                            </div>
                            <PictureStrip pictures={draft.pictures} thumbnailOf={thumbnailOf} altMax={limits.altText}
                                onChange={(pictures) => edit({ pictures })} onImageFailed={imageFailed} />
                            <FieldError message={refusedFor("media")} />
                        </div>

                        <div className="field">
                            <span className="label">Where it goes</span>
                            <TargetPicker accounts={options.accounts} limits={limits} targets={draft.targets} error={refusedFor("targets")}
                                onChange={(targets) => edit({ targets })} />
                        </div>
                        {save.error != null && unplaced && <div className="err" role="alert"><Icon name="alert" /><ErrorMessage error={save.error} /></div>}
                        {held && post && post.problems.length > 0 && (
                            <div className="err" role="alert"><Icon name="alert" />It can't go out yet. The problems are listed under "Before this can go out".</div>
                        )}
                    </div>
                </Panel>
                <div className="post-side">
                    <Panel title="Preview">
                        <PostPreview draft={draft} accounts={options.accounts} limits={limits} saved={post} thumbnailOf={thumbnailOf} />
                    </Panel>
                    <Panel title="Checks">
                        <PostChecks ref={checks} problems={post?.problems ?? null} warnings={post?.warnings ?? []} stale={dirty} />
                    </Panel>
                </div>
            </div>
            {picking && <PicturePicker taken={draft.pictures.map((p) => p.assetId)} max={limits.pictures} onAdd={add} onClose={() => setPicking(false)} />}
            {confirming && <PublishWindow post={confirming} onClose={() => setConfirming(null)} />}
            {deleting && post && <DeletePostWindow id={post.id} onClose={() => setDeleting(false)} onDeleted={() => navigate("/social/posts", { replace: true })} />}
        </div>
    );
}
