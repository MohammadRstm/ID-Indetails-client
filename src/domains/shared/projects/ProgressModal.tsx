import { useState } from "react";
import FormFailure from "@/domains/shared/projects/FormFailure";
import { toast } from "@/shared/components/Feedback/toast";
import { FieldError } from "@/shared/components/Forms/Field";
import NumberField from "@/shared/components/Forms/NumberField";
import Modal from "@/shared/components/Overlays/Modal";
import { WHOLE_PERCENT } from "@/shared/format/limits";
import { fmtDateY } from "@/shared/format/time";
import { useSetProjectProgress, type Project } from "./projectsApi";

/**
 * A project's progress set by hand (project:edit): a whole percentage that requirements then leave alone, until it is
 * put back to automatic, which follows them again (done ÷ total).
 */
export default function ProgressModal({ project, onClose }: { project: Project; onClose: () => void }) {
    const save = useSetProjectProgress(project.id);
    const [text, setText] = useState(String(project.progressPct));
    const byHand = project.progressSetAt != null;
    const percent = text.trim() === "" ? null : Number(text);
    const problem = percent == null ? "Enter a percentage from 0 to 100." : !Number.isInteger(percent) || percent < 0 || percent > 100 ? "A whole percentage from 0 to 100." : null;

    function submit(value: number | null) {
        if (save.isPending || (value != null && problem)) return;
        save.mutate(value, {
            onSuccess: (p) => {
                toast({ text: value == null ? "Progress back to automatic" : "Progress set", sub: `${project.title} · ${p.progressPct}%`, icon: "checkCircle" });
                onClose();
            },
        });
    }

    return (
        <Modal title="Progress" sub={project.title} onClose={onClose}
            foot={
                <>
                    <div className="grow">{save.error ? <FormFailure error={save.error} onForced={onClose} /> : null}</div>
                    {byHand && <button className="btn" disabled={save.isPending} onClick={() => submit(null)}>Back to automatic</button>}
                    <button className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary" disabled={save.isPending || problem != null} onClick={() => submit(percent)}>
                        {save.isPending ? "Saving…" : "Set progress"}
                    </button>
                </>
            }>
            <div className="field">
                <label className="label required" htmlFor="progress-pct">Progress</label>
                <div className="row" style={{ gap: 8, alignItems: "center" }}>
                    <NumberField id="progress-pct" shape={WHOLE_PERCENT} style={{ width: 90 }} value={text} onChange={setText}
                        onKeyDown={(e) => { if (e.key === "Enter") submit(percent); }} />
                    <span className="muted">%</span>
                </div>
                {problem ? <FieldError message={problem} />
                    : <div className="hint">
                        {byHand && project.progressSetBy
                            ? `Set by hand by ${project.progressSetBy.name} on ${fmtDateY(project.progressSetAt!)}. `
                            : "Now it follows the requirements: done ÷ total. "}
                        Set by hand, requirements leave it alone until it goes back to automatic.
                    </div>}
            </div>
        </Modal>
    );
}
