import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import Select from "@/shared/components/Forms/Select";
import Icon from "@/shared/icons/Icon";
import { useCampaigns, useSetPostCampaign } from "../campaigns/campaignsApi";
import type { SocialPost } from "./postsApi";

type Props = {
    /** The saved post: its campaign is changed at once. A post still being written (null) hands the choice to `onChange`. */
    post: SocialPost | null;
    /** A new post's campaign (an id, or null for none). */
    value: number | null;
    onChange: (campaignId: number | null) => void;
};

/**
 * The campaign a post belongs to. A new post sends its choice with its first save; a saved post changes campaign on
 * its own (PUT /social/posts/{id}/campaign), because saving its text never touches the campaign.
 */
export default function CampaignField({ post, value, onChange }: Props) {
    const campaigns = useCampaigns();
    const move = useSetPostCampaign(post?.id ?? 0);
    const current = post ? post.campaign?.id ?? null : value;
    const items = campaigns.data?.items ?? [];
    // a post's campaign older than the newest ones listed stays a choice, so the select never shows it as none
    const options = [
        { value: "", label: "None" },
        ...(post?.campaign && !items.some((c) => c.id === post.campaign?.id) ? [{ value: String(post.campaign.id), label: post.campaign.name }] : []),
        ...items.map((c) => ({ value: String(c.id), label: c.name })),
    ];

    function choose(next: string) {
        const id = next ? Number(next) : null;
        if (!post) return onChange(id);
        move.mutate(id, { onSuccess: (saved) => toast({ text: saved.campaign ? "Campaign changed" : "Taken out of its campaign", sub: saved.campaign?.name, icon: "checkCircle" }) });
    }

    return (
        <div className="field">
            <label className="label" htmlFor="post-campaign">Campaign</label>
            <Select id="post-campaign" value={current != null ? String(current) : ""} options={options} onChange={choose} disabled={move.isPending} searchable />
            {move.error != null && <div className="err" role="alert"><Icon name="alert" /><ErrorMessage error={move.error} /></div>}
        </div>
    );
}
