import { useEffect, useEffectEvent, useRef, useState } from "react";
import { loadFailed } from "@/api/queryState";
import Pager from "@/shared/components/Data-Tables/Pager";
import Empty from "@/shared/components/Feedback/Empty";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { ChipGroup, SearchInput } from "@/shared/components/Forms/Filters";
import Modal from "@/shared/components/Overlays/Modal";
import useDebounce from "@/shared/hooks/useDebounce";
import { plural } from "@/shared/format/labels";
import { KINDS, LIBRARY_PAGE_SIZE, useSocialAssets, type LibraryKind, type SocialAsset } from "../library/libraryApi";
import VideoMark from "../library/VideoMark";

const MAX_TIMER_MS = 2 ** 31 - 1;

type Props = {
    /** The library items already in the post: marked, and not offered twice. */
    taken: number[];
    /** The most pictures a post holds (the API's limit). */
    max: number;
    onAdd: (assets: SocialAsset[]) => void;
    onClose: () => void;
    /** Choosing one picture rather than several (the company logo): ticking another takes the first one's place. */
    single?: { title: string; sub: string; confirm: string };
};

/**
 * The library's ready pictures and videos, to choose some for a post. Choosing the company logo takes pictures only. Pictures already in the post are marked and can't be
 * chosen again, and no more can be chosen than the post has room for.
 */
export default function PicturePicker({ taken, max, onAdd, onClose, single }: Props) {
    const [typed, setTyped] = useState("");
    const search = useDebounce({ debounceTimeMs: 300, value: typed.trim() });
    const [page, setPage] = useState(1);
    const [kind, setKind] = useState<LibraryKind>("all");
    // the logo is a picture, whatever the library takes besides
    const query = useSocialAssets({ search, source: "all", kind: single ? "photo" : kind, page, ready: true });
    const [chosen, setChosen] = useState<SocialAsset[]>([]);
    const data = query.data;
    const videos = !single && !!data && data.maxVideoBytes > 0;
    const things = videos ? "pictures and videos" : "pictures";
    const room = Math.max(0, max - taken.length);
    const full = !single && chosen.length >= room;

    // thumbnail links are short-lived: the list is asked again when they have run out, or when a picture fails to load, once
    const expires = data?.linksExpireAt;
    const retried = useRef<string | undefined>(undefined);
    const reload = useEffectEvent(() => { void query.refetch(); });
    useEffect(() => {
        if (!expires) return;
        const timer = setTimeout(reload, Math.min(MAX_TIMER_MS, Math.max(0, new Date(expires).getTime() - Date.now())));
        return () => clearTimeout(timer);
    }, [expires]);
    const imageFailed = () => {
        if (retried.current === expires) return;
        retried.current = expires;
        void query.refetch();
    };

    const toggle = (asset: SocialAsset) => single ? setChosen([asset]) : setChosen((now) => now.some((a) => a.id === asset.id) ? now.filter((a) => a.id !== asset.id) : [...now, asset]);

    return (
        <Modal title={single?.title ?? "Add pictures"} sub={single?.sub ?? `Choose ${things} from the library.`} size="lg" onClose={onClose}
            foot={
                <>
                    <div className="grow muted">{single ? null : room === 0 ? `The post holds ${max} pictures already.` : full ? `The post has room for ${plural(room, "more picture")}.` : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={chosen.length === 0} onClick={() => onAdd(chosen)}>
                        {single?.confirm ?? `Add ${plural(chosen.length, "picture")}`}
                    </button>
                </>
            }>
            <div className="filters">
                <SearchInput value={typed} onChange={(v) => { setTyped(v); setPage(1); }} placeholder={`Search ${things}`} width={240} aria-label="Search the library" />
                {videos && <ChipGroup value={kind} aria-label="Kind" options={KINDS} onChange={(v) => { setKind(v); setPage(1); }} />}
            </div>
            {loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the library" />
                : !data ? <SkeletonLines lines={6} />
                    : data.items.length === 0 ? (
                        <Empty art={search ? "search" : "projects"} title={search || kind !== "all" ? `No ${things} match` : `No ${things} are ready`}
                            text={search || kind !== "all" ? "Try another search." : `Add ${things} in the library. They show here once they are prepared.`} />
                    ) : (
                        <>
                            <ul className="lib-pick-grid" aria-label={videos ? "Library pictures and videos" : "Library pictures"}>
                                {data.items.map((asset) => {
                                    const inPost = taken.includes(asset.id);
                                    const ticked = inPost || chosen.some((a) => a.id === asset.id);
                                    return (
                                        <li key={asset.id} className="lib-pick">
                                            <label className="lib-pick-label">
                                                <span className="lib-thumb post-pick-thumb">
                                                    {asset.thumbnailUrl && <img src={asset.thumbnailUrl} alt="" loading="lazy" onError={imageFailed} />}
                                                    {asset.kind === "video" && <VideoMark seconds={asset.durationSeconds} />}
                                                </span>
                                                <span className="lib-pick-row">
                                                    <input type={single ? "radio" : "checkbox"} name={single ? "pick-one" : undefined} checked={ticked} disabled={inPost || (!ticked && full)} aria-label={asset.name} onChange={() => toggle(asset)} />
                                                    <span className="trunc" title={asset.name}>{asset.name}</span>
                                                </span>
                                                {inPost && <span className="badge">In this post</span>}
                                            </label>
                                        </li>
                                    );
                                })}
                            </ul>
                            <Pager page={data.page} pageSize={LIBRARY_PAGE_SIZE} total={data.totalCount} onPage={setPage} />
                        </>
                    )}
        </Modal>
    );
}
