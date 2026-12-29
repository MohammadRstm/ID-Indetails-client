import { loadFailed } from "@/api/queryState";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import useDebounce from "@/shared/hooks/useDebounce";
import { useOrderPreview, type SaveSupplierOrder } from "./supplierOrdersApi";

/**
 * The client's PDF under the order, drawn again by the API a moment after each change, so it is the paper the
 * download gives. `order` is what is typed, or null while something in it is wrong: the last good one stays up.
 */
export default function OrderPreview({ id, order }: { id: number; order: SaveSupplierOrder | null }) {
    const typed = useDebounce({ value: order, debounceTimeMs: 600 });
    const preview = useOrderPreview(id, typed);
    const pages = preview.data;
    const state = order == null ? "Waiting: something above needs fixing" : order !== typed || preview.isFetching ? "Updating…" : pages ? "Up to date" : "";
    return (
        <section className="panel mt" aria-labelledby="po-preview">
            <div className="panel-head">
                <div className="grow">
                    <div className="panel-title" id="po-preview">Client's PDF</div>
                    <div className="panel-sub">What the client gets, without My share. It follows what you type.</div>
                </div>
                <span className="po-preview-state">{state}</span>
            </div>
            <div className="po-pages">
                {loadFailed(preview) ? <LoadError error={preview.error} retry={() => preview.refetch()} what="the preview" />
                    : pages ? pages.map((page, i) => <img key={i} src={`data:image/webp;base64,${page}`} alt={`Client's PDF, page ${i + 1} of ${pages.length}`} />)
                        : <SkeletonLines lines={8} />}
            </div>
        </section>
    );
}
