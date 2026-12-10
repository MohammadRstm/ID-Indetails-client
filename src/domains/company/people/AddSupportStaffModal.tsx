import { useState } from "react";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import AmountField from "@/shared/components/Forms/AmountField";
import DateInput from "@/shared/components/Forms/DateInput";
import { FieldError } from "@/shared/components/Forms/Field";
import Modal from "@/shared/components/Overlays/Modal";
import { money } from "@/shared/format/money";
import { addDays, companyToday, fmtDateY } from "@/shared/format/time";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { useAddSupportStaff } from "../../design/people/peopleWorkApi";

/**
 * A support staff member (a cleaner, a driver, a guard): someone the company pays who has no account (owner decisions,
 * 10 Dec 2026). No email and no invitation: they're active at once, paid a fixed monthly salary from the day they start.
 */
export default function AddSupportStaffModal({ onClose }: { onClose: () => void }) {
    const today = companyToday();
    const latest = addDays(today, 30);
    const add = useAddSupportStaff();
    const errors = useFormErrors();
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [position, setPosition] = useState("");
    const [phone, setPhone] = useState("");
    const [startedOn, setStartedOn] = useState(today);
    const [amount, setAmount] = useState(0);
    const [currency, setCurrency] = useState("USD");
    const firstError = !firstName.trim() && "Enter their first name.";
    const lastError = !lastName.trim() && "Enter their last name.";
    const startError = !startedOn ? "Pick the day they started." : startedOn > latest && "They can start at most a month from today.";
    const amountError = !(amount > 0) && "Enter their monthly salary.";

    function submit() {
        if (add.isPending) return;
        if (firstError || lastError || startError || amountError) return errors.tried();
        add.mutate({
            firstName: firstName.trim(), lastName: lastName.trim(), position: position.trim() || undefined, phone: phone.trim() || undefined,
            startedOn, amount, currency,
        }, {
            onSuccess: () => {
                toast({ text: `${firstName.trim()} ${lastName.trim()} added`, sub: `${money.fmt(amount, currency)} a month from ${fmtDateY(startedOn)}`, icon: "checkCircle" });
                onClose();
            },
        });
    }

    return (
        <Modal title="Add support staff" sub="A cleaner, a driver, a guard: paid a monthly salary, with no account in the app." onClose={onClose}
            foot={
                <>
                    <div className="grow">
                        {add.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={add.error} /></span>
                            : "They never sign in. Their salary is a company cost, never a project's."}
                    </div>
                    <button className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary" disabled={add.isPending} onClick={submit}>Add</button>
                </>
            }>
            <div className="grid g-2">
                <div className="field">
                    <label className="label required" htmlFor="ss-first">First name</label>
                    <input id="ss-first" className="input" autoFocus maxLength={100} value={firstName} onChange={(e) => setFirstName(e.target.value)} onBlur={errors.touch("first")} />
                    <FieldError message={errors.show("first", firstError)} />
                </div>
                <div className="field">
                    <label className="label required" htmlFor="ss-last">Last name</label>
                    <input id="ss-last" className="input" maxLength={100} value={lastName} onChange={(e) => setLastName(e.target.value)} onBlur={errors.touch("last")} />
                    <FieldError message={errors.show("last", lastError)} />
                </div>
            </div>
            <div className="grid g-2 mt">
                <div className="field">
                    <label className="label" htmlFor="ss-job">Job</label>
                    <input id="ss-job" className="input" maxLength={120} placeholder="e.g. Cleaner" value={position} onChange={(e) => setPosition(e.target.value)} />
                </div>
                <div className="field">
                    <label className="label" htmlFor="ss-phone">Phone</label>
                    <input id="ss-phone" className="input" type="tel" maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
            </div>
            <div className="grid g-2 mt">
                <div className="field">
                    <label className="label required" htmlFor="ss-salary">Monthly salary</label>
                    <AmountField id="ss-salary" value={amount} currency={currency} onChange={setAmount} onCurrency={setCurrency} onBlur={errors.touch("amount")} />
                    <FieldError message={errors.show("amount", amountError)} />
                </div>
                <div className="field">
                    <label className="label required" htmlFor="ss-start">Started on</label>
                    <DateInput id="ss-start" value={startedOn} max={latest} onChange={(v) => { setStartedOn(v); errors.touch("start")(); }} />
                    <FieldError message={errors.show("start", startError)} />
                </div>
            </div>
        </Modal>
    );
}
