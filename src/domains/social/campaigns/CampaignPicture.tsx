import { useState } from "react";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { campaignPictureUrl } from "./campaignRules";

/**
 * A campaign's picture, the one its website project carries: a card's cover in the list, a wide banner on its own page.
 * An icon stands in when it has none or the file doesn't load.
 */
export default function CampaignPicture({ fileId, banner, cover }: { fileId: number | null | undefined; banner?: boolean; cover?: boolean }) {
    const [failed, setFailed] = useState<number | null>(null);
    const shown = fileId != null && failed !== fileId;
    return (
        <span className={cx(banner ? "campaign-banner" : cover ? "campaign-cover" : "post-thumb")}>
            {shown ? <img src={campaignPictureUrl(fileId)} alt="" loading="lazy" onError={() => setFailed(fileId)} /> : <Icon name="flag" />}
        </span>
    );
}
