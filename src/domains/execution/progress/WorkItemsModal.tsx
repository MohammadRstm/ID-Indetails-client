import { useState } from "react";
import { errorMessage, toApiError } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import { Banner } from "@/shared/components/Data/Bits";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import DateInput from "@/shared/components/Forms/DateInput";
import { FieldError } from "@/shared/components/Forms/Field";
import NumberField from "@/shared/components/Forms/NumberField";
import Modal from "@/shared/components/Overlays/Modal";
import { TVA_PERCENT, WHOLE_PERCENT } from "@/shared/format/limits";
import { fmtDateY } from "@/shared/format/time";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import type { Project } from "../../shared/projects/projectsApi";
import { useSetWorkItems, useWorkTypes, type SiteProgress } from "./siteProgressApi";
import { equalPercents } from "./siteTimeline";

/** The most work types a site can have: the API's limit. */
const MAX_ITEMS = 50;

type Row = {
    typeId: number;
    name: string;
    startsOn: string;
    deadline: string;
    /** Its part of the site in percent, as typed. */
    weight: string;
    /** How far along one being added is, as typed. */
    start: string;
    /** How far along one already on the site is: that is corrected, not set here. */
    now: number | null;
};

/** Sets a site up: its deadline, the work types it has, and each one's dates and weight. Saved together. */
export default function WorkItemsModal({ project, site, onClose }: { project: Project; site: SiteProgress; onClose: () => void }) {
    const types = useWorkTypes();
    const save = useSetWorkItems(project.id);
    const errors = useFormErrors();
    const [siteDeadline, setSiteDeadline] = useState(site.deadline ?? "");
    const [equal, setEqual] = useState(!site.isSetUp || site.equalWeights);
    const [rows, setRows] = useState<Row[]>(() => site.items.map((i) => ({
        typeId: i.workType.id, name: i.workType.name, startsOn: i.startsOn ?? "", deadline: i.deadline,
        weight: String(Number((i.weight * 100).toFixed(2))), start: "", now: i.progressPct,
    })));

    // one on the site whose type was archived since can stay, so it is offered too
    const offered = [
        ...(types.data ?? []),
        ...site.items.map((i) => i.workType).filter((t) => !types.data?.some((o) => o.id === t.id)),
    ];
    const takenOff = site.items.filter((i) => !rows.some((r) => r.typeId === i.workType.id)).map((i) => i.workType.name);
    const past = rows.filter((r) => siteDeadline && r.deadline > siteDeadline);

    const failure = toApiError(save.error);
    const refused = failure.fieldErrors;
    /** Any change makes the last refusal out of date. */
    const edited = () => { if (save.error) save.reset(); };
    const change = (typeId: number, next: Partial<Row>) => { edited(); setRows(rows.map((r) => (r.typeId === typeId ? { ...r, ...next } : r))); };

    function toggle(type: { id: number; name: string }) {
        edited();
        if (rows.some((r) => r.typeId === type.id)) return setRows(rows.filter((r) => r.typeId !== type.id));
        const before = site.items.find((i) => i.workType.id === type.id);
        setRows([...rows, {
            typeId: type.id, name: type.name, startsOn: before?.startsOn ?? "", deadline: before?.deadline ?? siteDeadline,
            weight: "", start: "", now: before?.progressPct ?? null,
        }]);
    }

    function shareEqually(on: boolean) {
        edited();
        setEqual(on);
        // to start from: the equal split, to change from there
        if (!on) setRows(rows.map((r, i) => ({ ...r, weight: String(equalPercents(rows.length)[i]) })));
    }

    const starts = `The site starts on ${fmtDateY(site.startDate)}.`;
    const siteError = !siteDeadline ? "Give the site its deadline." : siteDeadline < site.startDate && `${starts} Its deadline can't be before that.`;
    const itemsError = !rows.length ? "Pick at least one work type." : rows.length > MAX_ITEMS && `At most ${MAX_ITEMS} work types.`;
    const startError = (r: Row) => r.startsOn !== "" && (r.startsOn < site.startDate ? starts : r.deadline !== "" && r.startsOn > r.deadline && "It can't start after its deadline.");
    const deadlineError = (r: Row) => !r.deadline ? "Give it a deadline." : r.deadline < site.startDate ? starts
        : siteDeadline !== "" && r.deadline > siteDeadline && `The site's deadline is ${fmtDateY(siteDeadline)}.`;
    const weightError = (r: Row) => !equal && !(Number(r.weight) > 0 && Number(r.weight) <= 100) && "Above 0%, and at most 100%.";
    const total = Math.round(rows.reduce((sum, r) => sum + Number(r.weight), 0) * 100) / 100;
    const totalError = !equal && rows.length > 0 && total !== 100 && `The weights add up to ${total}%: they must make 100%.`;

    function submit() {
        if (save.isPending) return;
        if (siteError || itemsError || totalError || rows.some((r) => startError(r) || deadlineError(r) || weightError(r))) return errors.tried();
        save.mutate({
            siteDeadline,
            items: rows.map((r) => ({
                workTypeId: r.typeId, startsOn: r.startsOn || null, deadline: r.deadline,
                weight: equal ? null : Math.round(Number(r.weight) * 100) / 10_000,
                progressPct: r.now == null && r.start !== "" ? Number(r.start) : null,
            })),
        }, {
            onSuccess: (saved) => {
                toast({ text: "Work types saved", sub: `${project.title} is at ${saved.progressPct}%`, icon: "checkCircle" });
                onClose();
            },
        });
    }

    return (
        <Modal size="lg" title={site.isSetUp ? "Work types and dates" : "Set up the site's progress"} sub={project.title} onClose={onClose}
            foot={
                <>
                    <div className="grow">{save.error && !Object.keys(refused).length ? <FieldError message={errorMessage(save.error)} /> : null}</div>
                    <button className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary" disabled={save.isPending} onClick={submit}>{save.isPending ? "Saving…" : "Save"}</button>
                </>
            }>
            {!site.isSetUp && site.progressPct > 0 && (
                <Banner tone="hold" icon="alert">
                    <b>This site is at {site.progressPct}% now.</b> From here on its progress comes from its work types, so say how far along each one is today.
                </Banner>
            )}
            <div className="field">
                <label className="label required" htmlFor="wi-site-deadline">The site's deadline</label>
                <DateInput id="wi-site-deadline" className="input mono" style={{ maxWidth: 220 }} value={siteDeadline}
                    onChange={(v) => { edited(); setSiteDeadline(v); errors.touch("site")(); }} />
                <FieldError message={errors.show("site", siteError) ?? refused.siteDeadline} />
                {past.length > 0 && (
                    <button type="button" className="btn btn-sm mt-s" onClick={() => { edited(); setRows(rows.map((r) => (past.includes(r) ? { ...r, deadline: siteDeadline } : r))); }}>
                        Move {past.length === 1 ? past[0].name : `the ${past.length} that end later`} to {fmtDateY(siteDeadline)}
                    </button>
                )}
            </div>
            <div className="field mt">
                <div className="label required">Work types on this site</div>
                {loadFailed(types) ? <LoadError error={types.error} retry={() => types.refetch()} what="the work types" />
                    : !types.data ? <SkeletonLines lines={1} /> : (
                        <div className="chips" role="group" aria-label="Work types on this site">
                            {offered.map((t) => {
                                const on = rows.some((r) => r.typeId === t.id);
                                return (
                                    <button key={t.id} type="button" className={cx("chip", on && "on")} aria-pressed={on} onClick={() => toggle(t)}>
                                        {on && <Icon name="check" />}{t.name}
                                    </button>
                                );
                            })}
                            {!offered.length && <span className="muted">There are none to pick yet. They are added in Settings, under Projects.</span>}
                        </div>
                    )}
                <div className="hint">You can add more later.</div>
                {takenOff.length > 0 && <div className="hint">Taken off: {takenOff.join(", ")}. What was reported on {takenOff.length === 1 ? "it" : "them"} is kept.</div>}
                <FieldError message={errors.show("items", itemsError) ?? refused.items} />
            </div>
            {rows.length > 0 && (
                <>
                    <label className="scope-check mt">
                        <input type="checkbox" checked={equal} onChange={(e) => shareEqually(e.target.checked)} />
                        <span>Every work type counts equally</span>
                    </label>
                    {rows.map((r, i) => (
                        <div key={r.typeId} className="wi-set" role="group" aria-label={r.name}>
                            <div className="wi-set-name"><b>{r.name}</b>{r.now != null && <span className="muted">at {r.now}%</span>}</div>
                            <div className="wi-set-fields">
                                <div className="field">
                                    <label className="label optional" htmlFor={`wi-start-${r.typeId}`}>Start</label>
                                    <DateInput id={`wi-start-${r.typeId}`} className="input mono" value={r.startsOn} placeholder="Optional" onChange={(v) => change(r.typeId, { startsOn: v })} />
                                    <FieldError message={startError(r) || refused[`items[${i}].startsOn`]} />
                                </div>
                                <div className="field">
                                    <label className="label required" htmlFor={`wi-end-${r.typeId}`}>Deadline</label>
                                    <DateInput id={`wi-end-${r.typeId}`} className="input mono" value={r.deadline}
                                        onChange={(v) => { change(r.typeId, { deadline: v }); errors.touch(`end-${r.typeId}`)(); }} />
                                    <FieldError message={(r.deadline ? deadlineError(r) || undefined : errors.show(`end-${r.typeId}`, deadlineError(r))) ?? refused[`items[${i}].deadline`]} />
                                </div>
                                {!equal && (
                                    <div className="field">
                                        <label className="label required" htmlFor={`wi-weight-${r.typeId}`}>Weight (%)</label>
                                        <NumberField id={`wi-weight-${r.typeId}`} shape={TVA_PERCENT} value={r.weight}
                                            onChange={(v) => { change(r.typeId, { weight: v }); errors.touch(`weight-${r.typeId}`)(); }} />
                                        <FieldError message={errors.show(`weight-${r.typeId}`, weightError(r)) ?? refused[`items[${i}].weight`]} />
                                    </div>
                                )}
                                {r.now == null && (
                                    <div className="field">
                                        <label className="label optional" htmlFor={`wi-now-${r.typeId}`}>Done so far (%)</label>
                                        <NumberField id={`wi-now-${r.typeId}`} shape={WHOLE_PERCENT} value={r.start} placeholder="0" onChange={(v) => change(r.typeId, { start: v })} />
                                        <FieldError message={refused[`items[${i}].progressPct`]} />
                                    </div>
                                )}
                            </div>
                            <FieldError message={refused[`items[${i}].workTypeId`]} />
                        </div>
                    ))}
                    <FieldError message={totalError || undefined} />
                    <div className="hint mt-s">Without a start, a work type counts from the first progress on it. One that was on this site before carries on from where it was left, unless you type a figure.</div>
                </>
            )}
        </Modal>
    );
}
