import { useRef, useState } from "react";
import { toApiError } from "@/api/errors";
import PlaceFields from "@/domains/website/WebsitePlaceFields";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import DateInput from "@/shared/components/Forms/DateInput";
import Field, { FieldError } from "@/shared/components/Forms/Field";
import { Toggle } from "@/shared/components/Forms/Filters";
import NumberField from "@/shared/components/Forms/NumberField";
import Select from "@/shared/components/Forms/Select";
import Modal from "@/shared/components/Overlays/Modal";
import { useDragOrder } from "@/shared/hooks/useDragOrder";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { useSaveJob, type ContractType, type Job, type JobInput, type PortfolioRule, type Workplace } from "../talentApi";
import { CONTRACT, PORTFOLIO, WORKPLACE } from "../talentLabels";

const MAX_TITLE = 120;
const MIN_DESCRIPTION = 20;
const MAX_DESCRIPTION = 8000;
const MAX_REQUIREMENTS = 30;
const MIN_REQUIREMENT = 3;
const MAX_REQUIREMENT = 300;
const PAY = { digits: 9, decimals: 0, max: 100_000_000 };
const CURRENCIES = ["USD", "EUR", "LBP", "GHS", "XAF", "SAR", "AED"];

type Requirement = { key: number; text: string; mustHave: boolean };

type Form = {
    title: string;
    country: string;
    city: string;
    workplace: Workplace;
    contractType: ContractType;
    description: string;
    payMin: string;
    payMax: string;
    payCurrency: string;
    payShown: boolean;
    portfolio: PortfolioRule;
    closesOn: string;
    requirements: Requirement[];
};

function formOf(job: Job | undefined): Form {
    return {
        title: job?.summary.title ?? "",
        country: job?.summary.country ?? "",
        city: job?.summary.city ?? "",
        workplace: job?.summary.workplace ?? "on_site",
        contractType: job?.summary.contractType ?? "full_time",
        description: job?.description ?? "",
        payMin: job?.payMin != null ? String(job.payMin) : "",
        payMax: job?.payMax != null ? String(job.payMax) : "",
        payCurrency: job?.payCurrency ?? "USD",
        payShown: job?.payShown ?? false,
        portfolio: job?.portfolio ?? "not_asked",
        closesOn: job?.summary.closesOn ?? "",
        requirements: (job?.requirements ?? [{ text: "", mustHave: true }]).map((r, i) => ({ key: i + 1, text: r.text, mustHave: r.mustHave })),
    };
}

/** What the form sends: the whole job, requirements in their order. Who hires for it is kept as it is. */
function inputOf(f: Form): JobInput {
    const payMin = f.payMin === "" ? null : Number(f.payMin);
    const payMax = f.payMax === "" ? null : Number(f.payMax);
    const paid = payMin != null || payMax != null;
    return {
        title: f.title.trim(),
        country: f.country,
        city: f.city,
        workplace: f.workplace,
        contractType: f.contractType,
        description: f.description.trim(),
        payMin,
        payMax,
        payCurrency: paid ? f.payCurrency : null,
        payShown: paid && f.payShown,
        portfolio: f.portfolio,
        closesOn: f.closesOn || null,
        ownerId: null,
        requirements: f.requirements.map((r) => ({ text: r.text.trim(), mustHave: r.mustHave })),
    };
}

/** What is wrong with the form, field by field, before it is sent (the API checks it all again). */
function problems(f: Form) {
    const title = f.title.trim();
    const description = f.description.trim();
    return {
        title: !title ? "Give the job a title." : title.length > MAX_TITLE ? `At most ${MAX_TITLE} characters.` : undefined,
        country: !f.country ? "Choose the country." : undefined,
        city: !f.city ? "Choose the city." : undefined,
        description: description.length < MIN_DESCRIPTION ? `Describe the job in at least ${MIN_DESCRIPTION} characters.` : undefined,
        pay: f.payMin !== "" && f.payMax !== "" && Number(f.payMax) < Number(f.payMin) ? "The most can't be less than the least." : undefined,
        requirements: f.requirements.map((r) => (r.text.trim().length < MIN_REQUIREMENT ? `At least ${MIN_REQUIREMENT} characters.` : undefined)),
    };
}

type JobEditorProps = {
    /** The job to change; none for a new one (a draft). */
    job?: Job;
    onClose: () => void;
    onSaved?: (job: Job) => void;
};

/**
 * A job as the careers page will show it: its title, place, description, an optional pay, and its requirements in
 * order, each a must-have or a nice-to-have. A new job is a draft until it is opened from its page.
 */
export default function JobEditor({ job, onClose, onSaved }: JobEditorProps) {
    const save = useSaveJob(job?.summary.id ?? null);
    const [form, setForm] = useState<Form>(() => formOf(job));
    const nextKey = useRef(form.requirements.length + 1);
    const errors = useFormErrors();
    const wrong = problems(form);
    const server = save.error ? toApiError(save.error).fieldErrors : {};
    const paid = form.payMin !== "" || form.payMax !== "";
    const set = <K extends keyof Form>(field: K, value: Form[K]) => setForm((f) => ({ ...f, [field]: value }));
    const setRequirement = (key: number, change: Partial<Requirement>) =>
        setForm((f) => ({ ...f, requirements: f.requirements.map((r) => (r.key === key ? { ...r, ...change } : r)) }));
    const order = (keys: number[]) => setForm((f) => ({ ...f, requirements: keys.map((k) => f.requirements.find((r) => r.key === k)!) }));
    const move = (index: number, by: -1 | 1) => {
        const keys = form.requirements.map((r) => r.key);
        [keys[index], keys[index + by]] = [keys[index + by], keys[index]];
        order(keys);
    };
    const drag = useDragOrder(form.requirements.map((r) => r.key), order, save.isPending);

    function submit() {
        errors.tried();
        if (wrong.title || wrong.country || wrong.city || wrong.description || wrong.pay || wrong.requirements.some(Boolean)) return;
        save.mutate(inputOf(form), {
            onSuccess: (saved) => {
                toast({ text: job ? "Job saved" : "Draft saved. Open it when it's ready for the careers page.", icon: "checkCircle" });
                onSaved?.(saved);
                onClose();
            },
        });
    }

    return (
        <Modal size="lg" title={job ? "Edit job" : "New job"} onClose={onClose} surfaceId={job ? "edit_job" : "new_job"}
            sub={job ? "Changes show on the careers page at once while the job is open." : "It is a draft: nothing shows on the careers page until you open it."}
            foot={
                <>
                    <div className="grow">{save.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={save.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={submit}>{job ? "Save" : "Save draft"}</button>
                </>
            }>
            <div className="stack" style={{ gap: 14 }}>
                <Field id="job-title" label="Title" required error={errors.show("title", wrong.title) ?? server.title}>
                    <input id="job-title" className="input" value={form.title} maxLength={MAX_TITLE} placeholder="Site engineer"
                        onChange={(e) => set("title", e.target.value)} onBlur={errors.touch("title")} />
                </Field>
                <PlaceFields idPrefix="job" country={form.country} city={form.city} cityOptional={false}
                    countryError={errors.show("place", wrong.country) ?? server.country} cityError={errors.show("place", wrong.city) ?? server.city}
                    onChange={(country, city) => setForm((f) => ({ ...f, country, city }))} onBlur={errors.touch("place")} />
                <div className="grid g-3">
                    <Field id="job-workplace" label="Where they work">
                        <Select id="job-workplace" value={form.workplace} onChange={(v) => set("workplace", v)}
                            options={(Object.keys(WORKPLACE) as Workplace[]).map((v) => ({ value: v, label: WORKPLACE[v] }))} />
                    </Field>
                    <Field id="job-contract" label="Contract">
                        <Select id="job-contract" value={form.contractType} onChange={(v) => set("contractType", v)}
                            options={(Object.keys(CONTRACT) as ContractType[]).map((v) => ({ value: v, label: CONTRACT[v] }))} />
                    </Field>
                    <Field id="job-closes" label="Closing day" error={server.closesOn} hint="Optional: the last day it takes applications.">
                        <DateInput id="job-closes" value={form.closesOn} onChange={(v) => set("closesOn", v)} />
                    </Field>
                </div>
                <Field id="job-description" label="Description" required error={errors.show("description", wrong.description) ?? server.description}
                    hint={`What the job is, the team and the work. Plain text, ${form.description.trim().length.toLocaleString()} of ${MAX_DESCRIPTION.toLocaleString()} characters.`}>
                    <AutoGrowTextarea id="job-description" className="textarea" minRows={5} maxRows={16} value={form.description} maxLength={MAX_DESCRIPTION}
                        onChange={(e) => set("description", e.target.value)} onBlur={errors.touch("description")} />
                </Field>

                <div>
                    <div className="label required">Requirements</div>
                    <p className="hint" style={{ marginTop: 2 }}>
                        In order of importance. A job opens with at least one must-have. Ask what someone can do, never who they are: age, gender,
                        religion, nationality, looks or family are refused. Ask for the right to work in the country instead of a nationality.
                    </p>
                    <div className="stack mt-s" style={{ gap: 6 }}>
                        {form.requirements.map((r, i) => (
                            <div key={r.key} className="row drag-item" style={{ gap: 8, alignItems: "flex-start" }} {...drag.item(r.key)}>
                                <span className="muted" aria-hidden style={{ paddingTop: 8, cursor: "grab" }}><Icon name="menu" /></span>
                                <div className="grow">
                                    <input className="input" aria-label={`Requirement ${i + 1}`} value={r.text} maxLength={MAX_REQUIREMENT}
                                        placeholder={i === 0 ? "Five years on residential sites" : "Another requirement"}
                                        onChange={(e) => setRequirement(r.key, { text: e.target.value })} onBlur={errors.touch(`requirement-${r.key}`)} />
                                    <FieldError message={errors.show(`requirement-${r.key}`, wrong.requirements[i])} />
                                </div>
                                <label className="row nowrap" style={{ gap: 6, paddingTop: 6 }}>
                                    <Toggle checked={r.mustHave} label={`Requirement ${i + 1} is a must-have`} onChange={(on) => setRequirement(r.key, { mustHave: on })} />
                                    <span className="sec" style={{ fontSize: 12 }}>{r.mustHave ? "Must-have" : "Nice to have"}</span>
                                </label>
                                <div className="row" style={{ gap: 2 }}>
                                    <button type="button" className="icon-btn" aria-label={`Move requirement ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="arrowUp" /></button>
                                    <button type="button" className="icon-btn" aria-label={`Move requirement ${i + 1} down`} disabled={i === form.requirements.length - 1} onClick={() => move(i, 1)}><Icon name="arrowDown" /></button>
                                    <button type="button" className="icon-btn" aria-label={`Remove requirement ${i + 1}`}
                                        onClick={() => setForm((f) => ({ ...f, requirements: f.requirements.filter((x) => x.key !== r.key) }))}><Icon name="trash" /></button>
                                </div>
                            </div>
                        ))}
                    </div>
                    <button type="button" className="btn btn-sm mt-s" disabled={form.requirements.length >= MAX_REQUIREMENTS}
                        onClick={() => setForm((f) => ({ ...f, requirements: [...f.requirements, { key: nextKey.current++, text: "", mustHave: false }] }))}>
                        <Icon name="plus" />Add a requirement
                    </button>
                    {form.requirements.length >= MAX_REQUIREMENTS && <span className="hint"> {MAX_REQUIREMENTS} at most.</span>}
                </div>

                <div className="grid g-3">
                    <Field id="job-pay-min" label="Pay from" error={server.payMin} hint="Optional, a month's pay.">
                        <NumberField id="job-pay-min" shape={PAY} value={form.payMin} onChange={(v) => set("payMin", v)} placeholder="None" />
                    </Field>
                    <Field id="job-pay-max" label="Pay up to" error={errors.show("pay", wrong.pay) ?? server.payMax}>
                        <NumberField id="job-pay-max" shape={PAY} value={form.payMax} onChange={(v) => { set("payMax", v); errors.touch("pay")(); }} placeholder="None" />
                    </Field>
                    <Field id="job-pay-currency" label="Currency" error={server.payCurrency}>
                        <Select id="job-pay-currency" value={form.payCurrency} disabled={!paid} onChange={(v) => set("payCurrency", v)}
                            options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
                    </Field>
                </div>
                <label className="row" style={{ gap: 8 }}>
                    <Toggle checked={paid && form.payShown} disabled={!paid} label="Show the pay on the careers page" onChange={(on) => set("payShown", on)} />
                    <span>Show the pay on the careers page</span>
                </label>
                <Field id="job-portfolio" label="Portfolio link" hint="Whether the form asks for a link to their work.">
                    <Select id="job-portfolio" value={form.portfolio} onChange={(v) => set("portfolio", v)} style={{ maxWidth: 260 }}
                        options={(Object.keys(PORTFOLIO) as PortfolioRule[]).map((v) => ({ value: v, label: PORTFOLIO[v] }))} />
                </Field>
            </div>
        </Modal>
    );
}
