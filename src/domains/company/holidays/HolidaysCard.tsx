import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { loadFailed } from "@/api/queryState";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import Panel from "@/shared/components/Data/Panel";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { plural } from "@/shared/format/labels";
import { addMonths, companyToday, MONTHS_LONG, partsOf } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { linkedMonth } from "../../shared/holidays/holidayCalendar";
import HolidayMonth from "../../shared/holidays/HolidayMonth";
import { holidayDays, useHolidays, type Holiday } from "../../shared/holidays/holidaysApi";
import HolidayModal from "./HolidayModal";

/**
 * The company holidays on the overview, a month at a time: each holiday's name on its days. Whoever sets the working
 * time (super admins) adds one, and opens one to change or remove it. A link with `holidays` (a holiday notification,
 * Proton, search) scrolls to the card, on the month it names.
 */
export default function HolidaysCard() {
    const permissions = usePermissions();
    const canSet = permissions.has(P.WORKING_TIME_MANAGE);
    const today = companyToday();
    const [params] = useSearchParams();
    const linked = params.get("holidays");
    const [month, setMonth] = useState(linkedMonth(linked) ?? today.slice(0, 7));
    useEffect(() => {
        if (linked != null) document.getElementById("co-holidays")?.scrollIntoView?.({ block: "start" });
    }, [linked]);
    const [open, setOpen] = useState<Holiday | "new" | null>(null);
    const p = partsOf(`${month}-01`);
    const holidays = useHolidays(p.year);
    const inMonth = (holidays.data ?? []).filter((h) => h.days.some((d) => d.startsWith(month)));

    return (
        <Panel id="co-holidays" title="Holidays"
            sub={holidays.data ? `${MONTHS_LONG[p.month]} ${p.year} · ${plural(inMonth.length, "holiday")} this month, ${holidays.data.length} in ${p.year}` : "Paid days off for everyone"}
            tools={
                <div className="row" style={{ gap: 6 }}>
                    <button className="btn btn-sm btn-quiet" aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><Icon name="chevronLeft" /></button>
                    <button className="btn btn-sm" disabled={month === today.slice(0, 7)} onClick={() => setMonth(today.slice(0, 7))}>Today</button>
                    <button className="btn btn-sm btn-quiet" aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><Icon name="chevronRight" /></button>
                    {canSet && <button className="btn btn-sm btn-primary" onClick={() => setOpen("new")}><Icon name="plus" />Add holiday</button>}
                </div>
            }>
            {loadFailed(holidays) ? <LoadError error={holidays.error} retry={() => holidays.refetch()} what="the holidays" />
                : !holidays.data ? <SkeletonLines lines={6} />
                    : <HolidayMonth month={month} days={holidayDays(holidays.data)} onOpen={canSet ? setOpen : undefined} />}
            <p className="hint mt-s">A holiday is a paid day off for everyone who works that day: nothing to log, and hours logged on it wait for a super admin's approval.</p>
            {open && <HolidayModal holiday={open === "new" ? undefined : open} onClose={() => setOpen(null)} />}
        </Panel>
    );
}
