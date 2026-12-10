import { useState, type ReactNode } from "react";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import { Toggle } from "@/shared/components/Forms/Filters";
import Select from "@/shared/components/Forms/Select";
import Modal from "@/shared/components/Overlays/Modal";
import { fmtDateY, fmtTime } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import {
    useApplication, useConsider, useDeleteApplicant, useJobs, useSetNote, useSetStatus,
    type Application, type ApplicationStatus,
} from "../talentApi";
import { APPLICATION_STATUS, RIGHT_TO_WORK, jobState, sourceLabel } from "../talentLabels";
import CvViewer from "./CvViewer";

const MAX_NOTE = 4000;
/** Only a web address is linked: anything else a form was sent with is shown as text. */
const isWebAddress = (url: string) => /^https?:\/\//i.test(url);

type ApplicantWindowProps = {
    id: number;
    canManage: boolean;
    onClose: () => void;
    /** Another of their applications, opened in the same window. */
    onOpen: (id: number) => void;
};

/**
 * One application: the CV beside what they answered, their other applications, and how it is going. Only a person
 * moves someone on; Not selected can tell them by email, once.
 */
export default function ApplicantWindow({ id, canManage, onClose, onOpen }: ApplicantWindowProps) {
    const query = useApplication(id);
    if (!query.data) {
        return (
            <Modal title="Applicant" onClose={onClose}>
                {query.isError ? <LoadError error={query.error} retry={() => query.refetch()} what="the application" /> : <SkeletonLines lines={6} />}
            </Modal>
        );
    }
    return <ApplicantDetail key={query.data.id} a={query.data} canManage={canManage} onClose={onClose} onOpen={onOpen} />;
}

function ApplicantDetail({ a, canManage, onClose, onOpen }: { a: Application; canManage: boolean; onClose: () => void; onOpen: (id: number) => void }) {
    const setStatus = useSetStatus(a.id);
    const setNote = useSetNote(a.id);
    const [status, setStatusValue] = useState<ApplicationStatus>(a.status);
    const [tell, setTell] = useState(false);
    const [note, setNoteValue] = useState(a.note ?? "");
    const [putting, setPutting] = useState(false);
    const [deleting, setDeleting] = useState(false);
    // they can be told once, and only that they weren't selected
    const canTell = status === "not_selected" && a.notSelectedEmailedAt == null;
    const statusChanged = status !== a.status || (canTell && tell);
    const noteChanged = note.trim() !== (a.note ?? "");
    const busy = setStatus.isPending || setNote.isPending;
    const error = setStatus.error ?? setNote.error;

    async function save() {
        try {
            if (statusChanged) await setStatus.mutateAsync({ status, tellApplicant: canTell && tell });
            if (noteChanged) await setNote.mutateAsync(note.trim() || null);
            toast({ text: canTell && tell ? `Saved, and ${a.name} was told by email` : "Saved", icon: "checkCircle" });
            setTell(false);
        } catch {
            // the error shows in the window's foot
        }
    }

    const facts: [string, ReactNode][] = [
        ["Email", <a className="link" href={`mailto:${a.email}`}>{a.email}</a>],
        ["Phone", a.phone ? <a className="link" href={`tel:${a.phone}`}>{a.phone}</a> : "–"],
        ["Lives in", [a.city, a.country].filter(Boolean).join(", ") || "–"],
        ...(a.jobId != null ? [["Can work there", a.rightToWork ? RIGHT_TO_WORK[a.rightToWork] : "Not said"] as [string, ReactNode]] : []),
        ["Can start", a.earliestStart ? fmtDateY(a.earliestStart) : "Not said"],
        ["Expected pay", a.expectedPay != null ? `${a.expectedPay.toLocaleString()} ${a.expectedPayCurrency ?? ""}`.trim() : "Not said"],
        ["Portfolio", a.portfolioUrl ? (isWebAddress(a.portfolioUrl)
            ? <a className="link" href={a.portfolioUrl} target="_blank" rel="noopener noreferrer nofollow" style={{ overflowWrap: "anywhere" }}>{a.portfolioUrl}</a>
            : <span style={{ overflowWrap: "anywhere" }}>{a.portfolioUrl}</span>) : "–"],
        ["Heard of us from", a.heardFrom ?? "–"],
        ["Came through", sourceLabel(a.source)],
        ["Kept for other roles", a.keepForFuture ? "Yes, they agreed to it" : "No"],
        ["Deleted on", a.deleteAfter ? fmtDateY(a.deleteAfter) : "Not yet: a job they applied to is still open"],
    ];

    return (
        <>
            <Modal size="xl" title={a.name} onClose={onClose} surfaceId="talent_applicant"
                sub={`${a.jobTitle ?? "General application"} · Sent ${fmtDateY(a.submittedAt)}, ${fmtTime(a.submittedAt)}${a.staffAdded ? " · Added by staff" : ""}`}
                foot={
                    <>
                        <div className="grow">{error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={error} /></span> : null}</div>
                        {canManage && <button type="button" className="btn" disabled={busy} onClick={() => setDeleting(true)}><Icon name="trash" />Delete person</button>}
                        {canManage && <button type="button" className="btn" disabled={busy} onClick={() => setPutting(true)}><Icon name="arrowRight" />Put forward</button>}
                        <button type="button" className="btn" onClick={onClose}>Close</button>
                        {canManage && <button type="button" className="btn btn-primary" disabled={busy || (!statusChanged && !noteChanged)} onClick={save}>Save</button>}
                    </>
                }>
                <div className="talent-applicant">
                    <CvViewer application={a} />
                    <div className="stack" style={{ gap: 14 }}>
                        <dl className="talent-facts stack" style={{ gap: 8 }}>
                            {facts.map(([label, value]) => <div key={label}><dt className="muted">{label}</dt><dd>{value}</dd></div>)}
                        </dl>
                        {a.otherApplications.length > 0 && (
                            <div>
                                <div className="label">Also applied</div>
                                <div className="stack" style={{ gap: 4 }}>
                                    {a.otherApplications.map((o) => (
                                        <button key={o.id} type="button" className="row link" style={{ gap: 8, textAlign: "left" }} onClick={() => onOpen(o.id)}>
                                            <span className="grow">{o.jobTitle ?? "General application"}</span>
                                            <span className={APPLICATION_STATUS[o.status].badge}>{APPLICATION_STATUS[o.status].label}</span>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                        <div className="field">
                            <label className="label" htmlFor="applicant-status">Status</label>
                            <Select id="applicant-status" value={status} disabled={!canManage} onChange={setStatusValue}
                                options={(Object.keys(APPLICATION_STATUS) as ApplicationStatus[]).map((s) => ({ value: s, label: APPLICATION_STATUS[s].label }))} />
                            {a.statusChangedAt && <div className="hint">Last changed {fmtDateY(a.statusChangedAt)}.</div>}
                        </div>
                        {a.notSelectedEmailedAt != null && <p className="hint">They were told by email on {fmtDateY(a.notSelectedEmailedAt)} that they weren't selected.</p>}
                        {canManage && canTell && (
                            <label className="row" style={{ gap: 8, alignItems: "flex-start" }}>
                                <Toggle checked={tell} label="Tell them by email" onChange={setTell} />
                                <span>
                                    Tell them by email
                                    <span className="hint" style={{ display: "block" }}>
                                        A short, kind note that they weren't selected{a.keepForFuture ? ", and that their CV is kept for other roles for 12 months" : ""}. It goes once.
                                    </span>
                                </span>
                            </label>
                        )}
                        <div className="field">
                            <label className="label" htmlFor="applicant-note">Note</label>
                            <AutoGrowTextarea id="applicant-note" className="textarea" minRows={3} maxRows={10} value={note} maxLength={MAX_NOTE} disabled={!canManage}
                                placeholder={canManage ? "For staff only: what was said, what's next" : undefined} onChange={(e) => setNoteValue(e.target.value)} />
                        </div>
                    </div>
                </div>
            </Modal>
            {putting && <PutForward a={a} onClose={() => setPutting(false)} onDone={(created) => { setPutting(false); onOpen(created.id); }} />}
            {deleting && <DeletePerson a={a} onClose={() => setDeleting(false)} onDone={onClose} />}
        </>
    );
}

/** Puts them forward for another job, with the same CV and answers. */
function PutForward({ a, onClose, onDone }: { a: Application; onClose: () => void; onDone: (created: Application) => void }) {
    const jobs = useJobs();
    const consider = useConsider(a.id);
    const taken = new Set([a.jobId, ...a.otherApplications.map((o) => o.jobId)]);
    const choices = (jobs.data?.jobs ?? []).filter((j) => !taken.has(j.id));
    const [jobId, setJobId] = useState("");
    const chosen = choices.find((j) => String(j.id) === jobId);

    return (
        <Modal size="sm" title="Put forward for another job" onClose={onClose}
            sub={`${a.name} becomes an applicant for it, with the same CV and answers. They get no email.`}
            foot={
                <>
                    <div className="grow">{consider.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={consider.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={!chosen || consider.isPending}
                        onClick={() => chosen && consider.mutate(chosen.id, {
                            onSuccess: (created) => { toast({ text: `${a.name} was put forward for ${chosen.title}`, icon: "checkCircle" }); onDone(created); },
                        })}>Put forward</button>
                </>
            }>
            {jobs.isError ? <LoadError error={jobs.error} retry={() => jobs.refetch()} what="the jobs" />
                : !jobs.data ? <SkeletonLines lines={2} />
                    : choices.length === 0 ? <p className="muted">There is no other job to put them forward for.</p>
                        : (
                            <div className="field">
                                <label className="label" htmlFor="put-forward-job">Job</label>
                                <Select id="put-forward-job" value={jobId} onChange={setJobId} searchable
                                    options={[{ value: "", label: "Choose a job" }, ...choices.map((j) => ({ value: String(j.id), label: `${j.title} (${jobState(j).label})` }))]} />
                            </div>
                        )}
        </Modal>
    );
}

/** The person, every application and every CV, for good: when they ask, or someone added by mistake. */
function DeletePerson({ a, onClose, onDone }: { a: Application; onClose: () => void; onDone: () => void }) {
    const remove = useDeleteApplicant();
    const count = a.otherApplications.length + 1;
    return (
        <Modal size="sm" title={`Delete ${a.name} for good?`} onClose={onClose}
            foot={
                <>
                    <div className="grow">{remove.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={remove.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-danger" disabled={remove.isPending}
                        onClick={() => remove.mutate(a.applicantId, { onSuccess: () => { toast({ text: `${a.name} was deleted`, icon: "checkCircle" }); onDone(); } })}>
                        <Icon name="trash" />Delete for good
                    </button>
                </>
            }>
            <p>
                This deletes {a.name}, {count === 1 ? "their application" : `all ${count} of their applications`} and every CV they sent. It can't be undone.
            </p>
            <p className="hint mt-s">Use it when they ask to be removed, or for someone added by mistake. Otherwise people are deleted by themselves when their time is up.</p>
        </Modal>
    );
}
