import { useState } from "react";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import Modal from "@/shared/components/Overlays/Modal";
import Icon from "@/shared/icons/Icon";
import { useAdAction, type AdAction, type AdRow } from "./adsApi";

const DONE: Record<AdAction, string> = { pause: "Ad paused", resume: "Ad started again", stop: "Ad stopped", retry: "Trying again" };

/**
 * What can be done with a campaign, one button for each of its `can…` flags: pause it, start it again, try a failed
 * boost again from where it stopped, or stop it for good (asked first: it can't be undone).
 */
export default function AdActions({ campaign }: { campaign: AdRow }) {
    const act = useAdAction(campaign.id);
    const [stopping, setStopping] = useState(false);
    const run = (action: AdAction) => act.mutate(action, { onSuccess: () => { setStopping(false); toast({ text: DONE[action], icon: "checkCircle" }); } });
    if (!campaign.canPause && !campaign.canResume && !campaign.canRetry && !campaign.canStop) return null;
    return (
        <div className="row wrap" style={{ gap: 8 }}>
            {act.error != null && !stopping && <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={act.error} /></span>}
            {campaign.canRetry && <button type="button" className="btn btn-primary" disabled={act.isPending} onClick={() => run("retry")}><Icon name="refresh" />Try again</button>}
            {campaign.canPause && <button type="button" className="btn" disabled={act.isPending} onClick={() => run("pause")}><Icon name="pause" />Pause</button>}
            {campaign.canResume && <button type="button" className="btn" disabled={act.isPending} onClick={() => run("resume")}><Icon name="play" />Start again</button>}
            {campaign.canStop && <button type="button" className="btn btn-danger" disabled={act.isPending} onClick={() => { act.reset(); setStopping(true); }}><Icon name="stop" />Stop</button>}
            {stopping && (
                <Modal title="Stop this ad?" onClose={() => setStopping(false)}
                    foot={
                        <>
                            <div className="grow">{act.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={act.error} /></span> : null}</div>
                            <button type="button" className="btn" onClick={() => setStopping(false)}>Keep it</button>
                            <button type="button" className="btn btn-danger" disabled={act.isPending} onClick={() => run("stop")}>Stop the ad</button>
                        </>
                    }>
                    <p>{campaign.name} stops spending now and is archived at Meta. This can't be undone: to show the post again, boost it anew.</p>
                </Modal>
            )}
        </div>
    );
}
