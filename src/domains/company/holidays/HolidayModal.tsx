import { useState } from "react";
import { errorMessage } from "@/api/errors";
import { toast } from "@/shared/components/Feedback/toast";
import { FieldError } from "@/shared/components/Forms/Field";
import Select from "@/shared/components/Forms/Select";
import Modal from "@/shared/components/Overlays/Modal";
import { plural } from "@/shared/format/labels";
import { addMonths, companyToday, fmtDate, fmtDayDate, fmtMinutes, MONTHS_LONG, partsOf } from "@/shared/format/time";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { holidayMonths } from "../../shared/holidays/holidayCalendar";
import HolidayMonth from "../../shared/holidays/HolidayMonth";
import {
    HOLIDAY_DAYS_MAX, HOLIDAY_FIRST_DAY, HOLIDAY_NAME_MAX, HOLIDAY_START_CHOICES, holidayDays, useHolidayHours, useHolidays, useRemoveHoliday,
    useSaveHoliday, type Holiday,
} from "../../shared/holidays/holidaysApi";

/**
 * Adds a company holiday, or changes or removes one: its name and the days it covers, picked on the month grid. Every
 * day is a paid day off with nothing to log. The API marks hours already logged on new days as overtime, so the form
 * says how many people that reaches, and warns when a day is in a closed month, whose pay then changes.
 */
/**
 * `month` ("yyyy-MM") is where a new holiday's grid opens: the month the calendar shows. From the year view, `year`
 * asks for the month first, from a list of that year's months, and the grid follows once one is picked.
 */
export default function HolidayModal({ holiday, month: shown, year, onClose }: { holiday?: Holiday; month?: string; year?: number; onClose: () => void }) {
    const today = companyToday();
    const [name, setName] = useState(holiday?.name ?? "");
    const [picked, setPicked] = useState(() => new Set(holiday?.days ?? []));
    // a day starts at an hour (minutes after midnight) or, without one here, is the whole day
    const [starts, setStarts] = useState<Record<string, number>>(() => Object.fromEntries((holiday?.starts ?? []).map((s) => [s.day, s.minute])));
    const [chosen, setMonth] = useState<string | null>(holiday?.days[0]?.slice(0, 7) ?? shown ?? (year != null ? null : today.slice(0, 7)));
    const month = chosen ?? today.slice(0, 7);
    const [removing, setRemoving] = useState(false);
    const save = useSaveHoliday();
    const remove = useRemoveHoliday();
    const errors = useFormErrors();
    const p = partsOf(`${month}-01`);
    const holidays = useHolidays(p.year);

    const days = [...picked].sort();
    const added = days.filter((d) => !holiday?.days.includes(d));
    const hours = useHolidayHours(added);
    const closedMonth = days.some((d) => d < `${today.slice(0, 7)}-01`);
    const nameError = !name.trim() ? "Name the holiday." : name.trim().length > HOLIDAY_NAME_MAX && `At most ${HOLIDAY_NAME_MAX} characters.`;
    const daysError = days.length === 0 ? "Pick at least one day." : days.length > HOLIDAY_DAYS_MAX && `A holiday covers at most ${HOLIDAY_DAYS_MAX} days.`;

    const toggle = (day: string) => setPicked((current) => {
        const next = new Set(current);
        if (!next.delete(day)) next.add(day);
        return next;
    });

    function submit() {
        if (save.isPending) return;
        if (nameError || daysError) return errors.tried();
        const dayStarts = days.filter((d) => starts[d] != null).map((d) => ({ day: d, minute: starts[d] }));
        save.mutate({ id: holiday?.id, name: name.trim(), days, starts: dayStarts }, {
            onSuccess: (h) => {
                toast({ text: `${h.name} ${holiday ? "saved" : "added"}`, sub: `${plural(h.days.length, "paid day")} off for everyone.`, icon: "checkCircle" });
                onClose();
            },
        });
    }

    function removeIt() {
        if (!holiday || remove.isPending) return;
        remove.mutate(holiday.id, {
            onSuccess: () => { toast({ text: `${holiday.name} removed`, icon: "trash" }); onClose(); },
        });
    }

    const failure = save.error ?? remove.error;

    return (
        <Modal title={holiday ? "Holiday" : "Add holiday"} sub="Paid days off for everyone: nothing to log on them." onClose={onClose}
            foot={
                <>
                    {holiday && (removing
                        ? <button className="btn btn-danger" disabled={remove.isPending} onClick={removeIt}><Icon name="trash" />Remove {holiday.name}</button>
                        : <button className="btn btn-quiet" onClick={() => setRemoving(true)}><Icon name="trash" />Remove</button>)}
                    <span className="grow" />
                    <button className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary" disabled={save.isPending} onClick={submit}>{holiday ? "Save" : "Add holiday"}</button>
                </>
            }>
            <div className="field">
                <label className="label required" htmlFor="holiday-name">Name</label>
                <input id="holiday-name" className="input" placeholder="e.g. Christmas" maxLength={HOLIDAY_NAME_MAX + 10} value={name}
                    onChange={(e) => setName(e.target.value)} onBlur={errors.touch("name")} />
                <FieldError message={errors.show("name", nameError)} />
            </div>

            {year != null && (
                <div className="field">
                    <label className="label required" htmlFor="holiday-month">Month</label>
                    <Select id="holiday-month" aria-label="Month" value={chosen ?? ""} onChange={(v) => v && setMonth(v)}
                        options={[{ value: "", label: "Choose a month…" }, ...holidayMonths(year).map((m) => ({ value: m, label: `${MONTHS_LONG[partsOf(`${m}-01`).month]} ${partsOf(`${m}-01`).year}` }))]} />
                    {chosen == null && <p className="hint mt-s">Pick the month first, then click the days the holiday covers.</p>}
                </div>
            )}

            {chosen != null && <div className="field">
                <div className="row" style={{ justifyContent: "space-between" }}>
                    <span className="label required">Days</span>
                    <div className="row" style={{ gap: 6 }}>
                        <button type="button" className="btn btn-sm btn-quiet" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><Icon name="chevronLeft" /></button>
                        <b>{MONTHS_LONG[p.month]} {p.year}</b>
                        <button type="button" className="btn btn-sm btn-quiet" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><Icon name="chevronRight" /></button>
                    </div>
                </div>
                <HolidayMonth month={month} days={holidayDays(holidays.data)} picked={picked} onPick={toggle} editing={holiday?.id} min={HOLIDAY_FIRST_DAY} />
                <p className="hint mt-s">
                    {days.length === 0 ? "Click the days the holiday covers. They don't have to follow each other."
                        : `${plural(days.length, "day")}: ${days.map(fmtDate).join(", ")}`}
                </p>
                {days.length > 0 && (
                    <div className="hol-starts mt-s">
                        {days.map((d) => (
                            <div key={d} className="row hol-start">
                                <span className="grow">{fmtDayDate(d)}</span>
                                <Select aria-label={`When ${fmtDayDate(d)} starts`} className="select sm" style={{ width: 170 }}
                                    value={starts[d] == null ? "" : String(starts[d])}
                                    onChange={(v) => setStarts((s) => {
                                        const next = { ...s };
                                        if (v === "") delete next[d];
                                        else next[d] = Number(v);
                                        return next;
                                    })}
                                    options={[{ value: "", label: "Whole day" }, ...HOLIDAY_START_CHOICES.map((m) => ({ value: String(m), label: `From ${fmtMinutes(m)}` }))]} />
                            </div>
                        ))}
                        <p className="hint">From a time: the day is worked until then, and the rest of each person's own hours is paid holiday.</p>
                    </div>
                )}
                <FieldError message={errors.show("days", daysError)} />
            </div>}
            {chosen == null && <FieldError message={errors.show("days", daysError)} />}

            {(hours.data?.people ?? 0) > 0 && (
                <div className="banner hold mt-s">
                    <Icon name="alert" />
                    <span>{plural(hours.data!.people, "person", "people")} already logged hours on these days. Their hours there will count as overtime.</span>
                </div>
            )}
            {closedMonth && (
                <div className="banner mt-s"><Icon name="info" /><span>Some days are in a closed month. That month's pay changes with the holiday.</span></div>
            )}
            {failure && <FieldError message={errorMessage(failure)} />}
        </Modal>
    );
}
