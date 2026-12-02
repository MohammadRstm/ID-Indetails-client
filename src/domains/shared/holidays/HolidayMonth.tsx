import { companyToday, DAYS, fmtDayDateY, partsOf } from "@/shared/format/time";
import { cx } from "@/shared/utils/cx";
import { monthGrid } from "./holidayCalendar";
import type { Holiday } from "./holidaysApi";

type Props = {
    /** "yyyy-MM". */
    month: string;
    /** The holiday days to show, each with its holiday. */
    days: Map<string, Holiday>;
    /** Opens a holiday from its day (the overview card). */
    onOpen?: (holiday: Holiday) => void;
    /** Picking days (the holiday form): the days picked, and what a click on one does. */
    picked?: Set<string>;
    onPick?: (day: string) => void;
    /** While picking: the holiday being changed, whose days are free to pick. */
    editing?: number;
    /** While picking: the first day that can be picked. */
    min?: string;
};

/**
 * A month of company holidays on the calendar grid. On the overview it shows each holiday's name on its days; in the
 * holiday form every day of the month is a toggle, and a day another holiday covers can't be picked.
 */
export default function HolidayMonth({ month, days, onOpen, picked, onPick, editing, min }: Props) {
    const today = companyToday();
    const keys = monthGrid(month);

    return (
        <div className="mcal-grid hcal">
            {keys.slice(0, 7).map((k) => <div key={k} className="mcal-wd">{DAYS[partsOf(k).weekday]}</div>)}
            {keys.map((k) => {
                const inMonth = k.startsWith(month);
                const holiday = days.get(k);
                const other = holiday && holiday.id !== editing ? holiday : undefined;
                const label = fmtDayDateY(k);
                if (onPick && inMonth) {
                    const on = picked?.has(k) ?? false;
                    const blocked = other != null || (min != null && k < min);
                    return (
                        <button key={k} type="button" aria-pressed={on} disabled={blocked}
                            aria-label={other ? `${label}, ${other.name}` : label}
                            title={other ? `${other.name} covers this day` : blocked ? "Holidays start from 1 November 2026" : undefined}
                            className={cx("mcal-cell hcal-pick", on && "on", other && "holiday", k === today && "today")}
                            onClick={() => onPick(k)}>
                            <span className="mcal-day">{partsOf(k).day}</span>
                            {other && <span className="mcal-hol">{other.name}</span>}
                        </button>
                    );
                }

                return (
                    <div key={k} role="group" aria-label={holiday ? `${label}, ${holiday.name}` : label}
                        className={cx("mcal-cell", !inMonth && "out", holiday && inMonth && "holiday", k === today && "today")}>
                        <div className="mcal-day">{partsOf(k).day}</div>
                        {holiday && inMonth && (onOpen
                            ? <button type="button" className="mcal-hol" onClick={() => onOpen(holiday)}>{holiday.name}</button>
                            : <span className="mcal-hol">{holiday.name}</span>)}
                    </div>
                );
            })}
        </div>
    );
}
