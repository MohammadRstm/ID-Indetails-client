import { useState } from "react";
import { toApiError } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import { ProjectTile } from "@/shared/components/Data/Bits";
import Empty from "@/shared/components/Feedback/Empty";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import CharCount from "@/shared/components/Forms/CharCount";
import { FieldError } from "@/shared/components/Forms/Field";
import { Segmented } from "@/shared/components/Forms/Filters";
import TimeField from "@/shared/components/Forms/TimeField";
import Modal from "@/shared/components/Overlays/Modal";
import { money } from "@/shared/format/money";
import { companyToday, fmtDayDate, fmtDayDateY, fmtDur, fmtH, fmtMonthY, fmtRange, monthKey } from "@/shared/format/time";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { usePersonEntries } from "../people/peopleWorkApi";
import { DAY, type Span } from "./day";
import { useRefusalPreview, useRefuseHours, type RefusalPreview } from "./refusalApi";
import { canSplit, firstPart, minuteIn, nextPart, partsError, refusedLogs, refusedMinutes, type Choice } from "./refuseParts";
import type { WorkEntry } from "./workApi";

const REASON_MAX = 500;

type RefuseHoursProps = {
    person: { id: number; name: string };
    /** The day whose logs are on offer. */
    day: string;
    /** The log it was opened from: picked whole to begin with. */
    entryId?: number;
    scrimClass?: string;
    onClose: () => void;
    /** Once hours were refused; closes the window by default. */
    onRefused?: () => void;
};

/**
 * Refuses hours someone logged on a day (work_entry:refuse): whole logs or parts of them, across projects, with a
 * reason they are told. What it does to their day, month and pay is worked out by the API and shown first.
 */
export default function RefuseHours({ person, day, entryId, scrimClass, onClose, onRefused = onClose }: RefuseHoursProps) {
    const entries = usePersonEntries(person.id, 1, 100, day);
    const [choices, setChoices] = useState<Record<number, Choice>>(entryId == null ? {} : { [entryId]: { take: "all", parts: [] } });
    const [reason, setReason] = useState("");
    const [allowRelog, setAllowRelog] = useState(false);
    const errors = useFormErrors();
    const refuse = useRefuseHours();

    const logs = [...(entries.data?.items ?? [])].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    const minutes = logs.reduce((sum, e) => sum + refusedMinutes(e, choices[e.id]), 0);
    const badParts = logs.some((e) => choices[e.id]?.take === "part" && partsError(e, choices[e.id].parts));
    const body = minutes > 0 && !badParts ? { userId: person.id, logs: refusedLogs(logs, choices) } : null;
    const preview = useRefusalPreview(body);
    const failure = refuse.error ?? preview.error;
    const stale = failure != null && toApiError(failure).code === "hours_changed";
    const reasonError = !reason.trim() && "Say why, so they know what was wrong.";

    function choose(id: number, choice: Choice) {
        refuse.reset();
        setChoices((c) => ({ ...c, [id]: choice }));
    }

    function lookAgain() {
        refuse.reset();
        setChoices({});
        void entries.refetch();
    }

    function save() {
        if (!body || reasonError || !preview.data) return errors.tried();
        refuse.mutate({ ...body, reason: reason.trim(), allowRelog }, {
            onSuccess: () => {
                toast({ text: `${fmtDur(minutes)} refused`, sub: `${person.name} · ${fmtDayDate(day)}`, icon: "checkCircle" });
                onRefused();
            },
        });
    }

    return (
        <Modal title="Refuse hours" sub={`${person.name} · ${fmtDayDateY(day)}`} size="md" scrimClass={scrimClass} onClose={onClose}
            foot={
                <>
                    <div className="grow">
                        {failure != null && (
                            <span className="err" role="alert">
                                <Icon name="alert" /><ErrorMessage error={failure} />
                                {stale && <button type="button" className="btn btn-sm" onClick={lookAgain}>Look again</button>}
                            </span>
                        )}
                    </div>
                    <button className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-danger" disabled={refuse.isPending || preview.loading} onClick={save}>
                        {refuse.isPending ? "Refusing…" : minutes ? `Refuse ${fmtDur(minutes)}` : "Refuse hours"}
                    </button>
                </>
            }>
            {loadFailed(entries) ? <LoadError error={entries.error} retry={() => entries.refetch()} what="their day" />
                : !entries.data ? <SkeletonLines lines={5} />
                    : logs.length === 0 ? <Empty art="time" title="Nothing logged on this day" /> : (
                        <>
                            <p className="muted" style={{ marginTop: 0 }}>Refused hours count nowhere: not in their hours, their pay or a project's cost.</p>
                            {logs.map((e) => <LogChoice key={e.id} log={e} choice={choices[e.id]} onChange={(c) => choose(e.id, c)} />)}
                            <FieldError message={errors.show("hours", minutes === 0 && !badParts && "Pick the hours to refuse.")} />

                            <div className="field mt">
                                <label className="label required" htmlFor="refuse-reason">Reason</label>
                                <AutoGrowTextarea id="refuse-reason" className="textarea" minRows={2} maxRows={5} maxLength={REASON_MAX} value={reason}
                                    placeholder="They read it with the refused hours" onChange={(e) => setReason(e.target.value)} onBlur={errors.touch("reason")} />
                                <CharCount length={reason.length} max={REASON_MAX} />
                                <FieldError message={errors.show("reason", reasonError)} />
                            </div>
                            <label className="scope-check mt">
                                <input type="checkbox" checked={allowRelog} onChange={(e) => setAllowRelog(e.target.checked)} />
                                <span>
                                    <b>Let them log this time again</b>
                                    <span className="muted"> - what they log counts at once, and you're told. You can also allow it later.</span>
                                </span>
                            </label>

                            {preview.data ? <Effect preview={preview.data} /> : preview.loading && <SkeletonLines lines={3} />}
                        </>
                    )}
        </Modal>
    );
}

/** One log of the day: keep it, refuse it all, or refuse parts of it. */
function LogChoice({ log, choice = { take: "none", parts: [] }, onChange }: { log: WorkEntry; choice?: Choice; onChange: (choice: Choice) => void }) {
    const another = nextPart(log, choice.parts);
    const setPart = (i: number, part: Span) => onChange({ take: "part", parts: choice.parts.map((p, j) => (j === i ? part : p)) });
    return (
        <div className="refuse-log" role="group" aria-label={`${log.project.title}, ${fmtRange(log.startedAt, log.endedAt)}`}>
            <div className="refuse-log-head">
                <ProjectTile icon={log.project.icon} tint={log.project.tint} size="sm" />
                <div className="grow" style={{ minWidth: 0 }}>
                    <div className="entry-desc">{log.description || log.project.title}</div>
                    <div className="entry-meta">
                        <span className="mono">{fmtRange(log.startedAt, log.endedAt)} · {fmtDur(log.minutes)}</span>
                        {log.description && <span>{log.project.title}</span>}
                    </div>
                </div>
                <Segmented aria-label="What to refuse" value={choice.take}
                    onChange={(take) => onChange({ take, parts: take === "part" ? [firstPart(log)] : [] })}
                    options={[{ value: "none", label: "Keep" }, ...(canSplit(log) ? [{ value: "part" as const, label: "Refuse part" }] : []), { value: "all", label: "Refuse all" }]} />
            </div>
            {choice.take === "part" && (
                <div className="refuse-parts">
                    {choice.parts.map((p, i) => (
                        <div key={i} className="row" style={{ gap: 8 }}>
                            <div style={{ width: 120 }}>
                                <TimeField label="Refuse from" value={p.s % DAY} onChange={(m) => setPart(i, { ...p, s: minuteIn(log, m) })} />
                            </div>
                            <span className="muted">→</span>
                            <div style={{ width: 120 }}>
                                <TimeField label="Refuse until" value={p.e % DAY} min={p.s % DAY} onChange={(m) => setPart(i, { ...p, e: minuteIn(log, m) })} />
                            </div>
                            {p.e > p.s && <span className="mono muted">{fmtDur(p.e - p.s)}</span>}
                            {choice.parts.length > 1 && (
                                <button type="button" className="icon-btn" aria-label="Remove this part"
                                    onClick={() => onChange({ take: "part", parts: choice.parts.filter((_, j) => j !== i) })}><Icon name="x" /></button>
                            )}
                        </div>
                    ))}
                    <FieldError message={partsError(log, choice.parts) ?? undefined} />
                    {another && (
                        <button type="button" className="btn btn-sm btn-quiet" onClick={() => onChange({ take: "part", parts: [...choice.parts, another] })}>
                            <Icon name="plus" />Another part of this log
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

/** What refusing the hours does, as the API worked it out: the day, and the month's short hours and pay. */
function Effect({ preview: { day, before, after, excuseGaveWay } }: { preview: RefusalPreview }) {
    const pay = (f: RefusalPreview["before"]) => money.fmt(f.pay ?? 0, f.currency ?? "USD", { exact: true });
    return (
        <div className="mt">
            <div className="tbl-wrap">
                <table className="tbl" aria-label="What this changes">
                    <thead><tr><th>What this changes</th><th className="r">Now</th><th className="r">After</th></tr></thead>
                    <tbody>
                        <tr><td>Hours counted that day</td><td className="r mono">{fmtH(before.dayMinutes)}</td><td className="r mono">{fmtH(after.dayMinutes)}</td></tr>
                        {before.shortMinutes != null && after.shortMinutes != null && (
                            <tr><td>Short hours in {fmtMonthY(day)}</td><td className="r mono">{fmtH(before.shortMinutes)}</td><td className="r mono">{fmtH(after.shortMinutes)}</td></tr>
                        )}
                        {before.pay != null && after.pay != null && (
                            <tr><td>Pay for {fmtMonthY(day)}</td><td className="r mono">{pay(before)}</td><td className="r mono">{pay(after)}</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
            {monthKey(day) === monthKey(companyToday()) && before.shortMinutes != null && (
                <div className="hint mt-s">The month is still running: this counts its remaining days as worked in full.</div>
            )}
            {excuseGaveWay && (
                <div className="banner mt-s" role="note">
                    <Icon name="info" /><div className="grow">An excuse this month gave way to hours they logged. Refusing hours doesn't bring it back: excuse them again if it should count.</div>
                </div>
            )}
        </div>
    );
}
