import { useState } from "react";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import DateInput from "@/shared/components/Forms/DateInput";
import { FieldError } from "@/shared/components/Forms/Field";
import { Segmented } from "@/shared/components/Forms/Filters";
import Modal from "@/shared/components/Overlays/Modal";
import { companyToday, fmtDateY } from "@/shared/format/time";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { useRecordStaffTimeOff } from "../../shared/timeOff/timeOffApi";

const NOTE_MAX = 500;

/**
 * Time off for a support staff member, who can't ask for it: a super admin records it and it counts at once (owner
 * decision, 10 Dec 2026). From the first of this month; unpaid days come off the month's salary, paid ones change nothing.
 * It shows on the company Calendar and on Company › Time off, where it can be corrected.
 */
export default function StaffTimeOffModal({ person, onClose }: { person: { id: number; name: string }; onClose: () => void }) {
    const today = companyToday();
    const monthStart = `${today.slice(0, 7)}-01`;
    const record = useRecordStaffTimeOff();
    const errors = useFormErrors();
    const [firstDay, setFirstDay] = useState(today);
    const [lastDay, setLastDay] = useState(today);
    const [paid, setPaid] = useState<"paid" | "unpaid">("paid");
    const [note, setNote] = useState("");
    const firstError = !firstDay ? "Pick the first day." : firstDay < monthStart && "Time off can be recorded from the first of this month.";
    const lastError = !lastDay ? "Pick the last day." : lastDay < firstDay && "The last day can't be before the first.";
    const noteError = note.trim().length > NOTE_MAX && `Keep the note to ${NOTE_MAX} characters.`;

    function submit() {
        if (record.isPending) return;
        if (firstError || lastError || noteError) return errors.tried();
        record.mutate({ userId: person.id, firstDay, lastDay, isPaid: paid === "paid", note: note.trim() || undefined }, {
            onSuccess: () => {
                toast({
                    text: `${person.name.split(" ")[0]} is off ${firstDay === lastDay ? fmtDateY(firstDay) : `${fmtDateY(firstDay)} to ${fmtDateY(lastDay)}`}`,
                    sub: paid === "paid" ? "Paid: their salary doesn't change" : "Unpaid: the days come off their salary",
                    icon: "checkCircle",
                });
                onClose();
            },
        });
    }

    return (
        <Modal title={`Record time off for ${person.name}`} sub="Support staff can't ask: it counts as soon as it's recorded." onClose={onClose}
            foot={
                <>
                    <div className="grow">{record.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={record.error} /></span> : null}</div>
                    <button className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary" disabled={record.isPending} onClick={submit}>Record time off</button>
                </>
            }>
            <div className="grid g-2">
                <div className="field">
                    <label className="label required" htmlFor="sto-first">First day</label>
                    <DateInput id="sto-first" value={firstDay} min={monthStart}
                        onChange={(v) => { setFirstDay(v); if (lastDay < v) setLastDay(v); errors.touch("first")(); }} />
                    <FieldError message={errors.show("first", firstError)} />
                </div>
                <div className="field">
                    <label className="label required" htmlFor="sto-last">Last day</label>
                    <DateInput id="sto-last" value={lastDay} min={firstDay || monthStart} onChange={(v) => { setLastDay(v); errors.touch("last")(); }} />
                    <FieldError message={errors.show("last", lastError)} />
                </div>
            </div>
            <div className="field mt">
                <div className="label">Pay</div>
                <Segmented aria-label="Paid or unpaid" value={paid} onChange={setPaid}
                    options={[{ value: "paid", label: "Paid" }, { value: "unpaid", label: "Unpaid" }]} />
                <div className="hint">{paid === "paid" ? "Their salary stays the same." : "Each working day off comes off that month's salary."}</div>
            </div>
            <div className="field mt">
                <label className="label" htmlFor="sto-note">Note</label>
                <input id="sto-note" className="input" maxLength={NOTE_MAX + 20} placeholder="Optional, e.g. Family matter" value={note}
                    onChange={(e) => setNote(e.target.value)} onBlur={errors.touch("note")} />
                <FieldError message={errors.show("note", noteError)} />
            </div>
        </Modal>
    );
}
