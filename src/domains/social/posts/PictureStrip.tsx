import CharCount from "@/shared/components/Forms/CharCount";
import { FieldError } from "@/shared/components/Forms/Field";
import { useDragOrder } from "@/shared/hooks/useDragOrder";
import { fmtClock } from "@/shared/format/clock";
import Icon from "@/shared/icons/Icon";
import VideoMark from "../library/VideoMark";
import { SHAPE_WORD, isEdited, shapesOf, type Shape } from "./editor/editorRules";
import { isVideo, type DraftPicture } from "./postRules";
import type { SocialPost, SocialPostVideo } from "./postsApi";

type Props = {
    pictures: DraftPicture[];
    /** The newest thumbnail link of a picture the post already holds; the one a picture was chosen with may have run out. */
    thumbnailOf: (picture: DraftPicture) => string | null;
    /** The most a description can hold (the API's limit). */
    altMax: number;
    onChange: (pictures: DraftPicture[]) => void;
    onImageFailed: () => void;
    /** The post as last saved, which holds the pictures that can be edited; null while the post is new. */
    saved: SocialPost | null;
    /** The shapes the places ticked on the form take pictures in: an edit is made for each. */
    shapes: Shape[];
    onEdit: (assetId: number, shape: Shape) => void;
    onUndoEdit: (assetId: number, shape: Shape) => void;
    /** Opens the window that cuts a video of the post. */
    onCut: (assetId: number) => void;
};

/** Where a video stands, in one quiet line. A video that goes out as it is says nothing needs doing. */
function VideoLine({ video }: { video: SocialPostVideo }) {
    switch (video.state) {
        case "as_is": return <div className="muted post-video-line">Goes out as it is.</div>;
        case "to_fit": return <div className="muted post-video-line">It isn't 9:16: it will be set whole on a black background. Cut it to fill the frame instead.</div>;
        case "processing": return <div className="muted post-video-line" role="status">Being made ready…</div>;
        case "ready": return <div className="muted post-video-line">Ready · {fmtClock(video.seconds)} as it goes out</div>;
        case "failed": return <div className="err post-video-line" role="alert"><Icon name="alert" />Couldn't be made ready. Save its cut again.</div>;
    }
}

/**
 * The post's pictures in the order they go out: each with a description for people who can't see it, and a way to
 * move it earlier or later or take it out. A video has no description and no picture editor: it is cut in its own window. They can be dragged into order, and the buttons do the same for the keyboard and touch.
 */
export default function PictureStrip({ pictures, thumbnailOf, altMax, onChange, onImageFailed, saved, shapes, onEdit, onUndoEdit, onCut }: Props) {
    const ids = pictures.map((p) => p.assetId);
    const drag = useDragOrder(ids, (next) => onChange(next.map((id) => pictures.find((p) => p.assetId === id)!)));

    const change = (assetId: number, altText: string) => onChange(pictures.map((p) => (p.assetId === assetId ? { ...p, altText } : p)));
    const move = (from: number, to: number) => {
        const next = [...pictures];
        next.splice(to, 0, next.splice(from, 1)[0]);
        onChange(next);
    };

    if (pictures.length === 0) return <p className="muted">No pictures yet.</p>;
    return (
        <ol className="post-pics" aria-label="Pictures, in the order they go out">
            {pictures.map((picture, i) => {
                const thumbnail = thumbnailOf(picture);
                const long = picture.altText.length > altMax;
                const media = saved?.media.find((m) => m.assetId === picture.assetId);
                const usable = saved?.canEdit ? shapesOf(saved) : [];
                const video = isVideo(picture);
                return (
                    <li key={picture.assetId} className="post-pic drag-item" {...drag.item(picture.assetId)}>
                        <span className="lib-thumb post-pic-thumb">
                            {thumbnail && <img src={thumbnail} alt="" onError={onImageFailed} />}
                            {video && <VideoMark seconds={picture.durationSeconds} />}
                        </span>
                        <div className="post-pic-body">
                            <div className="row">
                                <span className="post-pic-name trunc grow" title={picture.name}>{i + 1}. {picture.name}</span>
                                <button type="button" className="btn btn-sm" aria-label={`Move ${picture.name} earlier`} title="Move earlier" disabled={i === 0} onClick={() => move(i, i - 1)}>
                                    <Icon name="arrowUp" /><span className="post-pic-word">Move earlier</span>
                                </button>
                                <button type="button" className="btn btn-sm" aria-label={`Move ${picture.name} later`} title="Move later" disabled={i === pictures.length - 1} onClick={() => move(i, i + 1)}>
                                    <Icon name="arrowDown" /><span className="post-pic-word">Move later</span>
                                </button>
                                <button type="button" className="btn btn-sm" aria-label={`Remove ${picture.name}`} title="Remove" onClick={() => onChange(pictures.filter((p) => p !== picture))}>
                                    <Icon name="x" /><span className="post-pic-word">Remove</span>
                                </button>
                            </div>
                            {video ? (
                                <>
                                    <div className="row post-pic-edit">
                                        <button type="button" className="btn btn-sm" disabled={!media || !saved?.canEdit} aria-label={`Cut video ${picture.name}`}
                                            title={media ? undefined : "Save the post first"} onClick={() => onCut(picture.assetId)}>
                                            <Icon name="edit" />Cut video
                                        </button>
                                        {!media && <span className="muted">Save the post first</span>}
                                    </div>
                                    {media?.video && <VideoLine video={media.video} />}
                                </>
                            ) : (
                                <>
                                    <label className="label" htmlFor={`post-alt-${picture.assetId}`}>Description</label>
                                    <input id={`post-alt-${picture.assetId}`} className="input" aria-label={`Description of ${picture.name}`} value={picture.altText} autoComplete="off" placeholder="What the picture shows"
                                        onChange={(e) => change(picture.assetId, e.target.value)} />
                                    <div className="hint">It is read out to people who can't see the picture.</div>
                                    <CharCount length={picture.altText.length} max={altMax} />
                                    <FieldError message={long ? `The description can be at most ${altMax} characters.` : undefined} />
                                    {shapes.length > 0 && (
                                        <div className="row post-pic-edit">
                                            {shapes.map((shape) => {
                                                const ready = !!media && usable.includes(shape);
                                                const edited = !!media && isEdited(media, shape);
                                                return (
                                                    <span key={shape} className="row post-pic-shape">
                                                        <button type="button" className="btn btn-sm" disabled={!ready} aria-label={`Edit ${picture.name} for ${SHAPE_WORD[shape]}`}
                                                            title={ready ? undefined : "Save the post first"} onClick={() => onEdit(picture.assetId, shape)}>
                                                            <Icon name="edit" />Edit for {SHAPE_WORD[shape]}
                                                        </button>
                                                        {edited && <span className="badge badge-active">Edited for {SHAPE_WORD[shape]}</span>}
                                                        {edited && (
                                                            <button type="button" className="btn btn-sm" aria-label={`Use the automatic fit for ${picture.name} in the ${SHAPE_WORD[shape]}`} onClick={() => onUndoEdit(picture.assetId, shape)}>
                                                                Use the automatic fit
                                                            </button>
                                                        )}
                                                    </span>
                                                );
                                            })}
                                            {!!shapes.length && shapes.some((shape) => !media || !usable.includes(shape)) && <span className="muted">Save the post first</span>}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
