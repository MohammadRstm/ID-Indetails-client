import { useState } from "react";
import { toApiError } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import { ErrorMessage, ErrorText } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import DateInput from "@/shared/components/Forms/DateInput";
import { FieldError } from "@/shared/components/Forms/Field";
import Modal from "@/shared/components/Overlays/Modal";
import { companyToday } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { useCampaigns } from "../campaigns/campaignsApi";
import {
    defaultPeriod, estimateText, periodProblem, PLAN_LIMITS, tooManyQuestions, usePlanEstimate, useStartPlanRun,
} from "./planApi";

/** The API's refusal in the words of this window: a run already going is said plainly, anything else as the API says it. */
function refusal(error: unknown) {
    return toApiError(error).code === "social_plan_busy"
        ? <ErrorText text="Proton is already planning. Wait for it to finish or stop it." />
        : <ErrorMessage error={error} />;
}

/**
 * Asks Proton to plan the calendar (social:publish, social:manage and proton:use): which campaigns, and over which days. It shows what
 * the run would take before it starts; the API checks every limit again. The posts it schedules wait for approval.
 */
export default function PlanWindow({ onClose }: { onClose: () => void }) {
    const today = companyToday();
    const tomorrow = defaultPeriod(today).from;
    const campaigns = useCampaigns();
    const start = useStartPlanRun();
    const [chosen, setChosen] = useState<number[]>([]);
    const [from, setFrom] = useState(tomorrow);
    const [to, setTo] = useState(defaultPeriod(today).to);
    const estimate = usePlanEstimate(chosen);

    const period = periodProblem(from, to, today);
    const full = chosen.length >= PLAN_LIMITS.campaigns;
    const short = estimate.data != null && tooManyQuestions(estimate.data);
    const ready = chosen.length > 0 && period == null && estimate.data != null && !estimate.isPlaceholderData && !short;
    const fields = start.error ? toApiError(start.error).fieldErrors : {};

    const toggle = (id: number, on: boolean) => setChosen(on ? [...chosen, id] : chosen.filter((c) => c !== id));

    function submit() {
        if (!ready || start.isPending) return;
        start.mutate({ campaignIds: chosen, from, to }, { onSuccess: onClose });
    }

    const items = campaigns.data?.items ?? [];
    return (
        <Modal size="md" title="Plan with Proton" onClose={onClose}
            foot={
                <>
                    <div className="grow">
                        {start.error && Object.keys(fields).length === 0 && <span className="err" role="alert"><Icon name="alert" />{refusal(start.error)}</span>}
                    </div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={!ready || start.isPending} onClick={submit}>
                        {start.isPending ? "Starting…" : "Start planning"}
                    </button>
                </>
            }>
            <div className="post-form">
                <p>Proton reads each campaign's project, its pictures and files, and recent posts, then schedules posts across the period. Nothing goes out until someone approves it.</p>

                <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                    <legend className="label required">Campaigns</legend>
                    {campaigns.isPending ? <SkeletonLines lines={3} />
                        : loadFailed(campaigns) ? <LoadError error={campaigns.error} retry={() => campaigns.refetch()} what="the campaigns" />
                            : items.length === 0 ? <p className="muted">There are no campaigns yet. Start one on the Campaigns page.</p>
                                : (
                                    <ul className="stack" style={{ gap: 6, listStyle: "none", margin: 0, padding: 0 }} aria-label="Campaigns">
                                        {items.map((c) => {
                                            const on = chosen.includes(c.id);
                                            const project = c.project?.title ?? c.websiteProject?.title;
                                            return (
                                                <li key={c.id}>
                                                    <label className="post-tick">
                                                        <input type="checkbox" checked={on} disabled={!on && full} onChange={(e) => toggle(c.id, e.target.checked)} />
                                                        <span>{c.name}{project && <span className="muted"> · {project}</span>}</span>
                                                    </label>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                    <div className="hint">At most {PLAN_LIMITS.campaigns} campaigns at a time.</div>
                    <FieldError message={fields.campaignIds} />
                </fieldset>

                <div className="grid g-2">
                    <div className="field">
                        <label className="label required" htmlFor="plan-from">From</label>
                        <DateInput id="plan-from" value={from} min={tomorrow} required onChange={setFrom} />
                        <FieldError message={fields.from} />
                    </div>
                    <div className="field">
                        <label className="label required" htmlFor="plan-to">To</label>
                        <DateInput id="plan-to" value={to} min={from} required onChange={setTo} />
                        <FieldError message={fields.to} />
                    </div>
                </div>
                <FieldError message={period ?? undefined} />

                {chosen.length > 0 && (
                    estimate.isError ? <ErrorMessage error={estimate.error} />
                        : estimate.data && (
                            <div className="banner hold" role="note" aria-label="What it takes">
                                <Icon name="info" />
                                <div>
                                    {estimateText(estimate.data)}
                                    {short && <div><b>That's more than you have left this month.</b> Choose fewer campaigns.</div>}
                                </div>
                            </div>
                        )
                )}
            </div>
        </Modal>
    );
}
