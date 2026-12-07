import { useState } from "react";
import { toApiError } from "@/api/errors";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import CharCount from "@/shared/components/Forms/CharCount";
import { FieldError } from "@/shared/components/Forms/Field";
import Select from "@/shared/components/Forms/Select";
import Modal from "@/shared/components/Overlays/Modal";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { useWebsitePictures } from "../library/libraryApi";
import { CAMPAIGN_LIMITS, useSaveCampaign, type SocialCampaign } from "./campaignsApi";

type Props = {
    /** The campaign being changed; none starts a new one. */
    campaign?: SocialCampaign;
    onClose: () => void;
    /** Told the saved campaign, once it is. */
    onSaved?: (campaign: SocialCampaign) => void;
};

/** A campaign's name, brief and what it is about (social:manage): a new one, or the whole of one changed. */
export default function CampaignWindow({ campaign, onClose, onSaved }: Props) {
    const save = useSaveCampaign(campaign?.id ?? null);
    // the published website projects a campaign can be about: the same list as the library's website pictures
    const websiteProjects = useWebsitePictures().data;
    const errors = useFormErrors();
    const [name, setName] = useState(campaign?.name ?? "");
    const [brief, setBrief] = useState(campaign?.brief ?? "");
    const [about, setAbout] = useState(campaign?.websiteProject ? String(campaign.websiteProject.id) : "");

    const trimmed = name.trim();
    const problems = {
        name: trimmed === "" ? "Enter a name for the campaign." : trimmed.length > CAMPAIGN_LIMITS.name ? `The name can be at most ${CAMPAIGN_LIMITS.name} characters.` : undefined,
        brief: brief.length > CAMPAIGN_LIMITS.brief ? `The brief can be at most ${CAMPAIGN_LIMITS.brief} characters.` : undefined,
    };
    const refused = save.error != null ? toApiError(save.error).fieldErrors : {};
    const shown = (field: "name" | "brief") => errors.show(field, problems[field]) ?? refused[field];
    const clear = () => { if (save.error) save.reset(); };

    // a project that has since left the website's published ones stays as a choice, so saving never drops it unasked
    const options = [
        { value: "", label: "Nothing in particular" },
        ...(campaign?.websiteProject && !websiteProjects?.some((p) => p.websiteProjectId === campaign.websiteProject?.id)
            ? [{ value: String(campaign.websiteProject.id), label: campaign.websiteProject.title }] : []),
        ...(websiteProjects ?? []).map((p) => ({ value: String(p.websiteProjectId), label: p.title })),
    ];

    function submit() {
        if (problems.name || problems.brief) return errors.tried();
        save.mutate({
            name: trimmed,
            brief: brief.trim() || null,
            websiteProjectId: about ? Number(about) : null,
            // a project of the system is kept as it is: this window only names website projects
            projectId: campaign?.project?.id ?? null,
        }, {
            onSuccess: (saved) => {
                toast({ text: campaign ? "Campaign saved" : "Campaign started", sub: saved.name, icon: "checkCircle" });
                onSaved?.(saved);
                onClose();
            },
        });
    }

    return (
        <Modal title={campaign ? "Edit campaign" : "New campaign"} sub="A named run of posts about one thing." onClose={onClose}
            foot={
                <>
                    <div className="grow">{save.error != null && Object.keys(refused).length === 0 && <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={save.error} /></span>}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={submit}>{campaign ? "Save" : "Start campaign"}</button>
                </>
            }>
            <div className="post-form">
                <div className="field">
                    <label className="label required" htmlFor="campaign-name">Name</label>
                    <input id="campaign-name" className="input" value={name} autoComplete="off" placeholder="e.g. Villa Rizk, opening month"
                        onChange={(e) => { setName(e.target.value); clear(); }} onBlur={errors.touch("name")} onKeyDown={(e) => { if (e.key === "Enter") submit(); }} />
                    <CharCount length={name.length} max={CAMPAIGN_LIMITS.name} />
                    <FieldError message={shown("name")} />
                </div>
                <div className="field">
                    <label className="label" htmlFor="campaign-brief">Brief</label>
                    <AutoGrowTextarea id="campaign-brief" className="textarea" minRows={4} maxRows={12} value={brief} placeholder="What its posts are to say. Optional."
                        onChange={(e) => { setBrief(e.target.value); clear(); }} onBlur={errors.touch("brief")} />
                    <CharCount length={brief.length} max={CAMPAIGN_LIMITS.brief} />
                    <FieldError message={shown("brief")} />
                </div>
                <div className="field">
                    <label className="label" htmlFor="campaign-about">About</label>
                    <Select id="campaign-about" value={about} options={options} onChange={(v) => { setAbout(v); clear(); }} searchable />
                    <div className="hint">A project published on the website that the posts are about.</div>
                </div>
            </div>
        </Modal>
    );
}
