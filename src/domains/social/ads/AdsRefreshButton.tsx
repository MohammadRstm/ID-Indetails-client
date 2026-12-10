import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import Icon from "@/shared/icons/Icon";
import { useRefreshAds } from "./adsApi";

/** Reads the ad account now. Within five minutes of the last reading the API refuses, in its own words, shown beside the button. */
export default function AdsRefreshButton() {
    const refresh = useRefreshAds();
    const read = () => refresh.mutate(undefined, {
        onSuccess: ({ read: count }) => toast({ text: count === 1 ? "Read 1 campaign" : `Read ${count} campaigns`, icon: "checkCircle" }),
    });
    return (
        <div className="row wrap" style={{ gap: 8 }}>
            {refresh.isError && <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={refresh.error} /></span>}
            <button type="button" className="btn" disabled={refresh.isPending} aria-busy={refresh.isPending || undefined} onClick={read}>
                <Icon name="refresh" className={refresh.isPending ? "spin" : undefined} />Refresh
            </button>
        </div>
    );
}
