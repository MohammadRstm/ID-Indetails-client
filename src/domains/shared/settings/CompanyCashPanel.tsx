import { useState } from "react";
import { errorMessage } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import AmountField from "@/shared/components/Forms/AmountField";
import DateInput from "@/shared/components/Forms/DateInput";
import { FieldError } from "@/shared/components/Forms/Field";
import { Segmented } from "@/shared/components/Forms/Filters";
import Select from "@/shared/components/Forms/Select";
import { money } from "@/shared/format/money";
import { companyToday, fmtDateY } from "@/shared/format/time";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { CASH_FIRST_YEAR, useAddCashAdjustment, useCashYear, useRemoveCashAdjustment, useSetCashOpening, type CashYear } from "./companyCashApi";

const REASON_MAX = 300;

const usd = (amount: number) => money.fmt(amount, "USD", { exact: true });

function reasonError(reason: string) {
    return !reason.trim() ? "Say why." : reason.trim().length > REASON_MAX ? `Keep the reason to ${REASON_MAX} characters.` : false;
}

/** What the year starts with: the one set by hand, or last year's closing balance; a super admin sets or changes it with a reason. */
function Opening({ data, canEdit }: { data: CashYear; canEdit: boolean }) {
    const save = useSetCashOpening(data.year);
    const errors = useFormErrors();
    const start = data.opening ?? null;
    const [owing, setOwing] = useState<"credit" | "owing">(start != null && start < 0 ? "owing" : "credit");
    const [amount, setAmount] = useState(start == null ? 0 : Math.abs(start));
    const [reason, setReason] = useState("");
    const [editing, setEditing] = useState(false);
    const whyError = reasonError(reason);

    function submit() {
        if (save.isPending) return;
        if (whyError) return errors.tried();
        const value = owing === "owing" ? -amount : amount;
        save.mutate({ amount: value, reason: reason.trim() }, {
            onSuccess: () => {
                toast({ text: `${data.year} starts with ${usd(value)}`, sub: "The annual report's cash book uses it", icon: "checkCircle" });
                setReason("");
                setEditing(false);
            },
        });
    }

    const source = data.openingSet
        ? `Set by ${data.setBy ?? "a super admin"}${data.setAt ? ` on ${fmtDateY(data.setAt.slice(0, 10))}` : ""}: ${data.reason ?? ""}`
        : data.lastClosing != null ? `${data.year - 1}'s closing balance, carried over.`
            : data.year === data.firstYear ? "Not set yet: enter what the company worked out at the end of the year before."
                : `Not known yet: ${data.year - 1} has no opening either.`;

    return (
        <div className="cash-opening">
            <div className="row" style={{ gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
                <div className="u">Starts the year with</div>
                <div className="cash-figure">{start == null ? "-" : usd(start)}</div>
                {canEdit && !editing && (
                    <button className="btn btn-sm" onClick={() => setEditing(true)}><Icon name="edit" />{data.openingSet || data.lastClosing != null ? "Change" : "Set"}</button>
                )}
            </div>
            <div className="cash-note">{source}</div>
            {editing && (
                <div className="cash-form mt">
                    <div className="grid g-2">
                        <div className="field">
                            <label className="label required" htmlFor="cash-opening">Amount</label>
                            <div className="row" style={{ gap: 8 }}>
                                <Segmented aria-label="In credit or owing" value={owing} onChange={setOwing}
                                    options={[{ value: "credit", label: "In credit" }, { value: "owing", label: "Owing" }]} />
                                <div className="grow"><AmountField id="cash-opening" value={amount} currencies={false} onChange={setAmount} /></div>
                            </div>
                        </div>
                        <div className="field">
                            <label className="label required" htmlFor="cash-opening-why">Why</label>
                            <input id="cash-opening-why" className="input" maxLength={REASON_MAX + 20} placeholder="e.g. The accountant's closing figure for the year before"
                                value={reason} onChange={(e) => setReason(e.target.value)} onBlur={errors.touch("reason")} />
                            <FieldError message={errors.show("reason", whyError)} />
                        </div>
                    </div>
                    {save.error && <div className="err cash-gap"><Icon name="alert" /><ErrorMessage error={save.error} /></div>}
                    <div className="row mt" style={{ gap: 8, justifyContent: "flex-end" }}>
                        <button className="btn" onClick={() => setEditing(false)}>Cancel</button>
                        <button className="btn btn-primary" disabled={save.isPending} onClick={submit}>Save</button>
                    </div>
                </div>
            )}
        </div>
    );
}

/** Money put in or taken out by hand during the year, each with its reason; dated from the cash book's first day to today. */
function Adjustments({ data, canEdit }: { data: CashYear; canEdit: boolean }) {
    const today = companyToday();
    const first = `${data.year}-01-01`;
    const last = `${data.year}-12-31` < today ? `${data.year}-12-31` : today;
    const open = first <= today;
    const add = useAddCashAdjustment();
    const remove = useRemoveCashAdjustment();
    const errors = useFormErrors();
    const [kind, setKind] = useState<"in" | "out">("in");
    const [amount, setAmount] = useState(0);
    const [day, setDay] = useState(last);
    const [reason, setReason] = useState("");
    const amountError = !(amount > 0) && "Enter the amount.";
    const dayError = !day ? "Pick the day." : (day < first || day > last) && `Choose a day from ${fmtDateY(first)} to ${fmtDateY(last)}.`;
    const whyError = reasonError(reason);

    function submit() {
        if (add.isPending) return;
        if (amountError || dayError || whyError) return errors.tried();
        const value = kind === "out" ? -amount : amount;
        add.mutate({ day, amount: value, reason: reason.trim() }, {
            onSuccess: () => {
                toast({ text: `${kind === "out" ? "Taken out" : "Put in"}: ${usd(amount)}`, sub: fmtDateY(day), icon: "checkCircle" });
                setAmount(0);
                setReason("");
            },
        });
    }

    return (
        <div className="cash-adjustments">
            <div className="label">Money put in or taken out</div>
            {data.adjustments.length === 0 ? <div className="cash-note">None this year.</div> : (
                <div className="cash-list">
                    {data.adjustments.map((a) => (
                        <div key={a.id} className="row cash-row">
                            <div className="cash-day">{fmtDateY(a.day)}</div>
                            <div className="cash-amount num">{a.amount > 0 ? "+" : ""}{usd(a.amount)}</div>
                            <div className="grow" style={{ minWidth: 0 }}>
                                <div>{a.reason}</div>
                                <div className="cash-note">{a.by}</div>
                            </div>
                            {canEdit && (
                                <button className="icon-btn" aria-label={`Remove ${usd(a.amount)} on ${fmtDateY(a.day)}`} disabled={remove.isPending}
                                    onClick={() => remove.mutate(a.id, {
                                        onSuccess: () => toast({ text: "Removed", icon: "trash" }),
                                        onError: (e) => toast({ text: "It wasn't removed", sub: errorMessage(e), icon: "alert" }),
                                    })}><Icon name="trash" /></button>
                            )}
                        </div>
                    ))}
                </div>
            )}
            {canEdit && !open && <div className="cash-note">Money put in or taken out can be recorded from {fmtDateY(first)}.</div>}
            {canEdit && open && (
                <div className="cash-form mt">
                    <div className="grid g-3">
                        <div className="field">
                            <label className="label required" htmlFor="cash-adj-amount">Amount</label>
                            <Segmented aria-label="Put in or taken out" value={kind} onChange={setKind}
                                options={[{ value: "in", label: "Put in" }, { value: "out", label: "Taken out" }]} />
                            <div className="cash-gap"><AmountField id="cash-adj-amount" value={amount} currencies={false} onChange={setAmount} onBlur={errors.touch("amount")} /></div>
                            <FieldError message={errors.show("amount", amountError)} />
                        </div>
                        <div className="field">
                            <label className="label required" htmlFor="cash-adj-day">Day</label>
                            <DateInput id="cash-adj-day" value={day} min={first} max={last} onChange={(v) => { setDay(v); errors.touch("day")(); }} />
                            <FieldError message={errors.show("day", dayError)} />
                        </div>
                        <div className="field">
                            <label className="label required" htmlFor="cash-adj-why">Why</label>
                            <input id="cash-adj-why" className="input" maxLength={REASON_MAX + 20} placeholder="e.g. The owners brought money in"
                                value={reason} onChange={(e) => setReason(e.target.value)} onBlur={errors.touch("reason")} />
                            <FieldError message={errors.show("reason", whyError)} />
                        </div>
                    </div>
                    {add.error && <div className="err cash-gap"><Icon name="alert" /><ErrorMessage error={add.error} /></div>}
                    <div className="row mt" style={{ justifyContent: "flex-end" }}>
                        <button className="btn btn-primary" disabled={add.isPending} onClick={submit}><Icon name="plus" />Record</button>
                    </div>
                </div>
            )}
        </div>
    );
}

/**
 * Settings › Finance: the company's cash book, which the annual report shows from 2027. Each year starts with the
 * last one's closing balance unless a super admin sets it, with a reason; money put in or taken out by hand is
 * recorded with its reason. Money the CEOs take for themselves is a one-off expense, not this.
 */
export default function CompanyCashPanel() {
    const permissions = usePermissions();
    const canEdit = permissions.has(P.FINANCIAL_WRITE);
    const thisYear = Number(companyToday().slice(0, 4));
    const years = Array.from({ length: Math.max(1, thisYear + 2 - CASH_FIRST_YEAR) }, (_, i) => CASH_FIRST_YEAR + i);
    const [year, setYear] = useState(Math.max(CASH_FIRST_YEAR, Math.min(thisYear, years[years.length - 1])));
    const data = useCashYear(year);

    return (
        <div className="panel mt">
            <div className="panel-head">
                <div>
                    <div className="panel-title">Company cash</div>
                    <div className="panel-sub">What the annual report's cash book starts each year with, and money put in or taken out by hand. Kept from {CASH_FIRST_YEAR}.</div>
                </div>
                <Select aria-label="Year" value={String(year)} onChange={(v) => setYear(+v)} options={years.map((y) => ({ value: String(y), label: String(y) }))} />
            </div>
            <div className="panel-body">
                {loadFailed(data) ? <LoadError error={data.error} retry={() => data.refetch()} what="the cash book" />
                    : !data.data ? <SkeletonLines lines={3} /> : (
                        <>
                            <Opening key={`${data.data.year}-${data.data.opening ?? "none"}`} data={data.data} canEdit={canEdit} />
                            <Adjustments key={data.data.year} data={data.data} canEdit={canEdit} />
                        </>
                    )}
            </div>
        </div>
    );
}
