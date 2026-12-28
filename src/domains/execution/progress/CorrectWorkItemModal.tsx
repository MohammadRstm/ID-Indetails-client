import { useState, type FormEvent } from "react";
import { errorMessage, toApiError } from "@/api/errors";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import { FieldError } from "@/shared/components/Forms/Field";
import NumberField from "@/shared/components/Forms/NumberField";
import Modal from "@/shared/components/Overlays/Modal";
import { WHOLE_PERCENT } from "@/shared/format/limits";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import type { Project } from "../../shared/projects/projectsApi";
import { useCorrectWorkItem, type SiteWorkItem } from "./siteProgressApi";

/** The API's limit on the reason. */
const REASON_MAX = 500;

/** Corrects how far along one of a site's work types is: the new total and why, both kept in its history. */
export default function CorrectWorkItemModal({ project, item, onClose }: { project: Project; item: SiteWorkItem; onClose: () => void }) {
    const save = useCorrectWorkItem(project.id);
    const errors = useFormErrors();
    const [pct, setPct] = useState(String(item.progressPct));
    const [reason, setReason] = useState("");
    const refused = toApiError(save.error).fieldErrors;
    const pctError = pct === "" ? "Enter a percentage from 0 to 100." : Number(pct) === item.progressPct && `It is already at ${item.progressPct}%.`;
    const reasonError = !reason.trim() ? "Say why it changes." : reason.trim().length > REASON_MAX && `At most ${REASON_MAX} characters.`;

    function submit(e?: FormEvent) {
        e?.preventDefault();
        if (save.isPending) return;
        if (pctError || reasonError) return errors.tried();
        save.mutate({ itemId: item.id, progressPct: Number(pct), reason: reason.trim() }, {
            onSuccess: () => {
                toast({ text: `${item.workType.name} is now at ${Number(pct)}%`, sub: project.title, icon: "checkCircle" });
                onClose();
            },
        });
    }

    return (
        <Modal title={`Correct ${item.workType.name}`} sub={`${project.title} · at ${item.progressPct}% now`} onClose={onClose}
            foot={
                <>
                    <div className="grow">{save.error && !refused.progressPct && !refused.reason ? <FieldError message={errorMessage(save.error)} /> : null}</div>
                    <button className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary" disabled={save.isPending} onClick={() => submit()}>{save.isPending ? "Saving…" : "Save"}</button>
                </>
            }>
            <form onSubmit={submit}>
                <div className="field">
                    <label className="label required" htmlFor="wi-pct">How much is done (%)</label>
                    <NumberField id="wi-pct" shape={WHOLE_PERCENT} style={{ width: 110 }} value={pct}
                        onChange={(v) => { if (save.error) save.reset(); setPct(v); errors.touch("pct")(); }} />
                    <div className="hint">The new total, not what was added. It may go down.</div>
                    <FieldError message={errors.show("pct", pctError) ?? refused.progressPct} />
                </div>
                <div className="field mt">
                    <label className="label required" htmlFor="wi-why">Why it changes</label>
                    <AutoGrowTextarea id="wi-why" className="input" minRows={2} maxRows={8} value={reason} placeholder="e.g. Checked on site: two rooms are still open."
                        onChange={(e) => { if (save.error) save.reset(); setReason(e.target.value); }} onBlur={errors.touch("reason")} />
                    <FieldError message={errors.show("reason", reasonError) ?? refused.reason} />
                </div>
            </form>
        </Modal>
    );
}
