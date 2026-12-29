import LoadError from "@/shared/components/Feedback/LoadError";
import { FieldError } from "@/shared/components/Forms/Field";
import NumberField from "@/shared/components/Forms/NumberField";
import Select from "@/shared/components/Forms/Select";
import { WHOLE_PERCENT } from "@/shared/format/limits";
import { pctNote, type SiteWork } from "./siteWork";
import type { WorkEntry } from "./workApi";

/** Log work's two extra fields on an Execution site: the work type, and how much of it is done now. */
export default function SiteWorkFields({ work, edited, endsAt }: { work: SiteWork; edited: WorkEntry | null; endsAt: string }) {
    const { errors } = work;
    if (work.failed && !work.types.length) return <div className="mt"><LoadError error={work.failed.error} retry={work.failed.retry} what="the site's work types" /></div>;
    const pctError = errors.show("pct", work.pctError);
    const note = pctNote(work.item, work.pct, endsAt, edited);
    return (
        <div className="grid g-2 mt">
            <div className="field">
                <label className="label required" htmlFor="lw-type">Work type</label>
                <Select id="lw-type" value={work.itemId == null ? "" : String(work.itemId)} onChange={(v) => work.pickItem(+v)} options={work.types} disabled={work.loading && !work.types.length} />
                <FieldError message={errors.show("type", work.itemError)} />
            </div>
            <div className="field">
                <label className="label required" htmlFor="lw-pct">Percentage</label>
                <NumberField id="lw-pct" shape={WHOLE_PERCENT} style={{ width: 110 }} value={work.pct} onChange={(v) => { work.setPct(v); errors.touch("pct")(); }} />
                {pctError ? <FieldError message={pctError} />
                    : note ? <div className="hint warn" role="status">{note}</div>
                        : <div className="hint">How much of it is done now, in all - not what you added.</div>}
            </div>
        </div>
    );
}
