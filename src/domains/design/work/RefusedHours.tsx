import { useState, type ReactNode } from "react";
import { errorMessage } from "@/api/errors";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { useCurrentUser } from "@/app/session/useSession";
import { ProjectTile } from "@/shared/components/Data/Bits";
import { toast } from "@/shared/components/Feedback/toast";
import MediaLightbox from "@/shared/components/Overlays/MediaLightbox";
import { addDays, companyToday, fmtDayDate, fmtDayDateY, fmtDur, fmtRange, relDay } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { useOpenRefusedDay, useRefusedHours, useUndoRefusal, type RefusedHours } from "./refusalApi";

/** One stretch of refused time: struck through, why, and whether it can be logged again. */
export function RefusedRow({ refused: r, mine, right }: { refused: RefusedHours; mine: boolean; right?: ReactNode }) {
    const [viewing, setViewing] = useState(false);
    const again = mine
        ? (r.relogOpen ? "You can log this time again." : "It can't be logged again unless a super admin allows it.")
        : (r.relogOpen ? "They can log this time again." : "They can't log this time again.");
    return (
        <div className="entry refused">
            <div className="entry-when">
                <div className="entry-dur mono">{fmtDur(r.minutes)}</div>
                <div className="entry-range mono">{fmtRange(r.startedAt, r.endedAt)}</div>
            </div>
            <div className="grow">
                <div className="entry-desc">{r.description || r.project.title}</div>
                <div className="entry-meta">
                    <span className="badge badge-hold">Refused</span>
                    <span className="row" style={{ gap: 5 }}><ProjectTile icon={r.project.icon} tint={r.project.tint} size="sm" />{r.project.title}</span>
                    {r.attachment && <button type="button" className="btn btn-sm btn-quiet" onClick={() => setViewing(true)}><Icon name="file" />View file</button>}
                </div>
                <div className="refused-why">{r.refusedBy.name}: {r.reason}</div>
                <div className="muted" style={{ fontSize: "11.5px" }}>{again}</div>
            </div>
            {right}
            {viewing && r.attachment && <MediaLightbox file={r.attachment} onClose={() => setViewing(false)} />}
        </div>
    );
}

/** A day of My work with refused hours and nothing else logged: a card of its own among the days. */
export function RefusedDayCard({ day, refused }: { day: string; refused: RefusedHours[] }) {
    return (
        <div className="panel day-card">
            <div className="day-card-head">
                <div style={{ minWidth: 0 }}>
                    <h3 className="day-card-title">{relDay(day)}</h3>
                    <div className="day-card-sub">{fmtDayDateY(day)}</div>
                </div>
            </div>
            <div className="day-card-entries">{refused.map((r) => <RefusedRow key={r.id} refused={r} mine />)}</div>
        </div>
    );
}

/** In Log work: the day's refused hours and why, so they aren't logged again by mistake. */
export function RefusedNote({ refused }: { refused: RefusedHours[] }) {
    if (refused.length === 0) return null;
    return (
        <div className="banner refused-note" role="note">
            <Icon name="info" />
            <div className="grow">
                {refused.map((r) => (
                    <div key={r.id}>
                        {fmtRange(r.startedAt, r.endedAt)} on {r.project.title} was refused: {r.reason}{" "}
                        {r.relogOpen ? "You can log this time again." : "It can't be logged again unless a super admin allows it."}
                    </div>
                ))}
            </div>
        </div>
    );
}

/**
 * On a profile: the hours refused in the last year, newest day first; nothing when there are none. With work_entry:refuse,
 * a refusal can be undone and a day opened for logging again, but never on one's own hours.
 */
export function RefusedHoursPanel({ userId, first }: { userId: number | null; first: string }) {
    const permissions = usePermissions();
    const me = useCurrentUser();
    const today = companyToday();
    const list = useRefusedHours(userId, addDays(today, -365), today, userId != null || permissions.has(P.WORK_ENTRY_VIEW_OWN));
    const undo = useUndoRefusal();
    const open = useOpenRefusedDay();
    if (!list.data?.length) return null;

    const mine = userId == null || userId === me.id;
    const canRefuse = !mine && permissions.has(P.WORK_ENTRY_REFUSE);
    const days = new Map<string, RefusedHours[]>();
    for (const r of [...list.data].sort((a, b) => a.startedAt.localeCompare(b.startedAt))) days.set(r.day, [...(days.get(r.day) ?? []), r]);

    const bringBack = (r: RefusedHours) => undo.mutate(r.id, {
        onSuccess: () => toast({ text: `${fmtDur(r.minutes)} count again`, sub: `${r.person.name} · ${fmtDayDate(r.day)}`, icon: "refresh" }),
        onError: (e) => toast({ text: "The refusal wasn't undone", sub: errorMessage(e), icon: "alert" }),
    });
    const allow = (day: string) => open.mutate({ userId: userId!, day }, {
        onSuccess: () => toast({ text: `${first} can log the refused time again`, sub: fmtDayDate(day), icon: "checkCircle" }),
        onError: (e) => toast({ text: "The day wasn't opened", sub: errorMessage(e), icon: "alert" }),
    });

    return (
        <div className="panel mt">
            <div className="panel-head">
                <div><div className="panel-title">Refused hours</div><div className="panel-sub">Logged in the last year and refused by a super admin: they count nowhere.</div></div>
            </div>
            <div className="panel-body" style={{ paddingTop: 2 }}>
                {[...days].sort(([a], [b]) => b.localeCompare(a)).map(([day, refused]) => (
                    <div key={day} className="day-group work-day">
                        <div className="day-head">
                            <h4>{relDay(day)}</h4>
                            <span className="muted" style={{ fontSize: "11.5px" }}>{fmtDayDateY(day)}</span>
                            <span className="day-total mono">{fmtDur(refused.reduce((t, r) => t + r.minutes, 0))}</span>
                            {canRefuse && refused.some((r) => !r.relogOpen) && (
                                <button type="button" className="btn btn-sm" disabled={open.isPending} onClick={() => allow(day)}>Let them log it again</button>
                            )}
                        </div>
                        {refused.map((r) => (
                            <RefusedRow key={r.id} refused={r} mine={mine}
                                right={canRefuse && <button type="button" className="btn btn-sm btn-quiet" disabled={undo.isPending} onClick={() => bringBack(r)}><Icon name="refresh" />Undo refusal</button>} />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}
