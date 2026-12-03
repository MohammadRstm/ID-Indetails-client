import CharCount from "@/shared/components/Forms/CharCount";
import { FieldError } from "@/shared/components/Forms/Field";
import { useDragOrder } from "@/shared/hooks/useDragOrder";
import Icon from "@/shared/icons/Icon";
import type { DraftPicture } from "./postRules";

type Props = {
    pictures: DraftPicture[];
    /** The newest thumbnail link of a picture the post already holds; the one a picture was chosen with may have run out. */
    thumbnailOf: (picture: DraftPicture) => string | null;
    /** The most a description can hold (the API's limit). */
    altMax: number;
    onChange: (pictures: DraftPicture[]) => void;
    onImageFailed: () => void;
};

/**
 * The post's pictures in the order they go out: each with a description for people who can't see it, and a way to
 * move it earlier or later or take it out. They can be dragged into order, and the buttons do the same for the keyboard and touch.
 */
export default function PictureStrip({ pictures, thumbnailOf, altMax, onChange, onImageFailed }: Props) {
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
                return (
                    <li key={picture.assetId} className="post-pic drag-item" {...drag.item(picture.assetId)}>
                        <span className="lib-thumb post-pic-thumb">
                            {thumbnail && <img src={thumbnail} alt="" onError={onImageFailed} />}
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
                            <label className="label" htmlFor={`post-alt-${picture.assetId}`}>Description</label>
                            <input id={`post-alt-${picture.assetId}`} className="input" aria-label={`Description of ${picture.name}`} value={picture.altText} autoComplete="off" placeholder="What the picture shows"
                                onChange={(e) => change(picture.assetId, e.target.value)} />
                            <div className="hint">It is read out to people who can't see the picture.</div>
                            <CharCount length={picture.altText.length} max={altMax} />
                            <FieldError message={long ? `The description can be at most ${altMax} characters.` : undefined} />
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
