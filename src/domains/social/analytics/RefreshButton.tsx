import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import Icon from "@/shared/icons/Icon";
import { useRefreshSocialAnalytics } from "./analyticsApi";

/**
 * Reads the figures from Facebook and Instagram now. The API refuses when they were read in the last five minutes, and
 * says so in its own words, shown beside the button.
 */
export default function RefreshButton() {
    const refresh = useRefreshSocialAnalytics();
    const read = () => refresh.mutate(undefined, {
        onSuccess: ({ read: count }) => toast({
            text: count === 1 ? "Read the figures of 1 account or post" : `Read the figures of ${count} accounts and posts`,
            icon: "checkCircle",
        }),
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
