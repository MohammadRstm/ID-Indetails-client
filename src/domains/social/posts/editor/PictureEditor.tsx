import { Suspense, lazy, useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ErrorBoundary } from "react-error-boundary";
import { toApiError } from "@/api/errors";
import { ErrorMessage, ErrorText } from "@/shared/components/Feedback/ErrorText";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import { Segmented } from "@/shared/components/Forms/Filters";
import Icon from "@/shared/icons/Icon";
import { useSocialSettings } from "../../socialApi";
import { fetchRender, useSaveRender, type SocialPost, type SocialPostMedia } from "../postsApi";
import { loadImage, logoAddress, toJpegFile } from "./editorImages";
import {
    FEED_RATIOS, SHAPE_WORD, isEdited, nearestRatio, savedRatio, stateFromText, stateText, withRatio, type Shape,
} from "./editorRules";
import type { EditorResult } from "./EditorCanvas";

// the editor is large: it is fetched only when a picture is opened in it
const EditorCanvas = lazy(() => import("./EditorCanvas"));

type Props = { post: SocialPost; media: SocialPostMedia; shape: Shape; onClose: () => void };

type Loaded = { source: string; state: object | null; ratio: number; logoUrl: string | null; notes: string[] };
type Load = { status: "loading" } | { status: "failed"; message: string } | { status: "ready"; loaded: Loaded };

/** Gets what the editor starts from: the picture (checked to be readable), the company logo and an edit made before. It never throws: a picture that can't be opened comes back as the reason. */
async function openEditor(postId: number, media: SocialPostMedia, shape: Shape, logoUrl: string | null): Promise<Load> {
    const notes: string[] = [];
    const source = media.workingUrl!;
    try {
        await loadImage(source);
    } catch {
        return { status: "failed", message: "The picture couldn't be opened for editing. Check the connection and try again." };
    }

    let logo: string | null = null;
    let logoImage: HTMLImageElement | null = null;
    if (logoUrl) {
        try {
            logo = await logoAddress(logoUrl);
            logoImage = await loadImage(logo);
        } catch {
            logo = null;
            notes.push("The company logo couldn't be loaded, so it isn't offered this time.");
        }
    }

    let state: object | null = null;
    if (isEdited(media, shape)) {
        try {
            const detail = await fetchRender(postId, media.id, shape);
            state = stateFromText(detail.designState, logoImage);
            if (!state) notes.push("The earlier edit can't be carried on, so this starts from the picture again.");
        } catch {
            notes.push("The earlier edit couldn't be opened, so this starts from the picture again.");
        }
    }
    const ratio = (state && savedRatio(state)) ?? nearestRatio(shape, media.width, media.height);
    return { status: "ready", loaded: { source, state, ratio, logoUrl: logo, notes } };
}

/**
 * A full-window editor for one picture of a post, for one shape: crop (locked to the shapes that place takes),
 * rotate, light and colour, filters, text and the company logo. Saving keeps the result as the picture that goes out.
 * An edit made before is reopened from the state the API kept with it.
 */
export default function PictureEditor({ post, media, shape, onClose }: Props) {
    const word = SHAPE_WORD[shape];
    const settings = useSocialSettings();
    const save = useSaveRender(post.id);
    const [started, setLoad] = useState<Load>({ status: "loading" });
    const load: Load = media.workingUrl ? started : { status: "failed", message: "This picture has no working copy to edit yet." };
    // the shape and the state the editor was last started with, once the person has changed them
    const [shaped, setShaped] = useState<{ ratio: number; state: object } | null>(null);
    const [round, setRound] = useState(0);
    const [asking, setAsking] = useState(false);
    const modified = useRef(false);
    const latest = useRef<unknown>(null);
    const dialog = useRef<HTMLDivElement>(null);
    const logoUrl = settings.data?.logo?.url ?? null;
    const settled = !settings.isPending;

    const open = useEffectEvent(() => openEditor(post.id, media, shape, logoUrl));
    useEffect(() => {
        if (!settled || !media.workingUrl) return;
        let current = true;
        void open().then((result) => { if (current) setLoad(result); });
        return () => { current = false; };
    }, [settled, media.workingUrl]);

    const close = () => (modified.current ? setAsking(true) : onClose());
    const closeEvent = useEffectEvent(close);
    useEffect(() => {
        dialog.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") closeEvent();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, []);

    async function onSave(result: EditorResult) {
        try {
            const file = await toJpegFile(result.dataUrl, result.width, result.height);
            const saved = await save.mutateAsync({ mediaId: media.id, shape, file, designState: stateText(result.state) });
            // someone who doesn't publish takes a scheduled post back to approval by changing it
            const waits = post.status === "scheduled" && saved.status === "awaiting_approval";
            toast(waits
                ? { text: "Picture saved. The post waits for approval again.", icon: "checkCircle" }
                : { text: "Picture saved", sub: `This is the picture that goes out for the ${word}.`, icon: "checkCircle" });
            modified.current = false;
            onClose();
        } catch {
            // the API's answer is shown above the editor, which stays open
        }
    }

    // a shape or a size the API won't take is named for the file; anything else it says is shown as it is
    const refusedFile = save.error != null ? toApiError(save.error).fieldErrors.file : undefined;
    const ready = load.status === "ready" ? load.loaded : null;
    const ratio = shaped?.ratio ?? ready?.ratio ?? 1;
    const startState = shaped ? shaped.state : ready?.state ?? null;
    const pickRatio = (value: string) => {
        const next = Number(value);
        setShaped({ ratio: next, state: withRatio(latest.current ?? startState, next) });
        setRound((n) => n + 1);
    };

    return createPortal(
        <div className="pic-editor" role="dialog" aria-modal="true" aria-label={`Edit ${media.name} for the ${word}`} tabIndex={-1} ref={dialog}>
            <div className="pic-editor-bar">
                <strong>Edit for {word}</strong>
                <span className="muted trunc" title={media.name}>{media.name}</span>
                {shape === "feed" && ready && (
                    <Segmented aria-label="Shape of the picture" value={String(ratio)} onChange={pickRatio}
                        options={FEED_RATIOS.map((r) => ({ value: String(r.ratio), label: r.label }))} />
                )}
                {shape === "vertical" && <span className="badge">9:16</span>}
                <span className="grow" />
                <button type="button" className="btn btn-sm" onClick={close}><Icon name="x" />Close</button>
            </div>
            {asking && (
                <div className="pic-editor-note" role="alertdialog" aria-label="Drop the changes?">
                    <span className="grow">Drop what you changed in this picture?</span>
                    <button type="button" className="btn btn-sm" onClick={() => setAsking(false)}>Keep editing</button>
                    <button type="button" className="btn btn-sm btn-danger" onClick={onClose}>Drop changes</button>
                </div>
            )}
            {save.error != null && <div className="pic-editor-note err" role="alert"><Icon name="alert" />{refusedFile ? <ErrorText text={refusedFile} /> : <ErrorMessage error={save.error} />}</div>}
            {ready && ready.notes.map((n) => <div key={n} className="pic-editor-note" role="status">{n}</div>)}
            <div className="pic-editor-body">
                {load.status === "loading" && <div aria-busy="true"><SkeletonLines lines={6} /></div>}
                {load.status === "failed" && (
                    <div className="pic-editor-note err" role="alert"><Icon name="alert" /><span className="grow">{load.message}</span><button type="button" className="btn btn-sm" onClick={onClose}>Close</button></div>
                )}
                {ready && (
                    <ErrorBoundary resetKeys={[round]}
                        fallbackRender={() => <div className="pic-editor-note err" role="alert"><Icon name="alert" /><span className="grow">The editor couldn't open this picture. Close it and try again.</span><button type="button" className="btn btn-sm" onClick={onClose}>Close</button></div>}>
                        <Suspense fallback={<div aria-busy="true"><SkeletonLines lines={6} /></div>}>
                            <EditorCanvas key={round} source={ready.source} shape={shape} ratio={ratio} state={startState} logoUrl={ready.logoUrl}
                                onModify={(s) => { latest.current = s; modified.current = true; }}
                                onSave={onSave} onClose={(unsaved) => (unsaved ? setAsking(true) : close())} />
                        </Suspense>
                    </ErrorBoundary>
                )}
            </div>
        </div>,
        document.body,
    );
}
