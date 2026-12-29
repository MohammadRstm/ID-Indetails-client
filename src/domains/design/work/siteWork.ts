import { useState } from "react";
import { loadFailed } from "@/api/queryState";
import { useSiteProgress, type SiteWorkItem } from "@/domains/execution/progress/siteProgressApi";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import type { WorkEntry } from "./workApi";

/*
 * What a log on an Execution site says of it: which of the site's work types the work was on, and how much of that is
 * done now, in all.
 */

export type SiteWork = ReturnType<typeof useSiteWork>;

/** The two fields a site adds to Log work. The site is null on a Design project; an edited entry starts them as it has them. */
export function useSiteWork(siteId: number | null, edited: WorkEntry | null) {
    const site = useSiteProgress(siteId ?? 0, siteId != null);
    const [itemId, setItemId] = useState<number | null>(edited?.workItemId ?? null);
    // the percentage as typed; until then, where the work type is now
    const [typed, setTyped] = useState<string | null>(null);
    // the work type Proton named, until the site's own have loaded
    const [named, setNamed] = useState<string | null>(null);
    const errors = useFormErrors();

    if (named != null && site.data) {
        const match = site.data.items.find((i) => i.workType.name.toLowerCase() === named.toLowerCase());
        setNamed(null);
        if (match) setItemId(match.id);
    }

    const item = site.data?.items.find((i) => i.id === itemId);
    const types = (site.data?.items ?? []).map((i) => ({ value: String(i.id), label: i.workType.name }));
    // an entry keeps its work type after it was taken off the site
    const own = edited?.workItemId != null && edited.project.id === siteId ? edited : null;
    if (own && !types.some((t) => t.value === String(own.workItemId))) types.push({ value: String(own.workItemId), label: own.workType ?? "Work type" });

    const pct = typed ?? String((own?.workItemId === itemId ? own?.progressPct : item?.progressPct) ?? "");
    const itemError = itemId == null && "Pick the work type.";
    const pctError = pct === "" && "Enter a percentage from 0 to 100.";

    return {
        item, itemId, types, pct, errors, itemError, pctError,
        loading: site.isPending,
        failed: loadFailed(site) ? { error: site.error, retry: () => void site.refetch() } : null,
        complete: !itemError && !pctError,
        body: { workItemId: itemId, progressPct: pct === "" ? null : Number(pct) },
        /** Another work type starts at its own percentage; one typed before any was picked stays. */
        pickItem: (id: number) => {
            if (itemId != null) setTyped(null);
            setItemId(id);
        },
        setPct: setTyped,
        /** Another project: its fields start again, or as the edited entry has them on its own. */
        start: (id: number | null) => {
            setItemId(edited?.project.id === id ? edited.workItemId : null);
            setTyped(null);
        },
        /** After a log, for the next: the same work type, from where it now is. */
        next: () => setTyped(null),
        /** What Proton was told, once the site is picked. Returns the fields it filled. */
        fill: (workType: string | null, progressPct: number | null) => {
            setNamed(workType);
            if (progressPct != null) setTyped(String(progressPct));
            return [workType && "work type", progressPct != null && "percentage"].filter((f): f is string => !!f);
        },
    };
}

/**
 * What to know before saving a percentage. The work done last says where a work type is, so one said by later work stays;
 * a lower one is worth a second look, though it may be right.
 */
export function pctNote(item: SiteWorkItem | undefined, pct: string, endsAt: string, edited: WorkEntry | null): string | null {
    if (!item || pct === "" || Number(pct) === item.progressPct) return null;
    const last = item.lastReport;
    // the same moment the API counts from: when the work ended, or when it was logged if that is still ahead
    const own = last?.kind === "work" && edited?.workItemId === item.id
        && Date.parse(last.at) === Math.min(Date.parse(edited.endedAt), Date.parse(edited.updatedAt ?? edited.createdAt));
    if (last && !own && Date.parse(last.at) > Math.min(Date.parse(endsAt), Date.now())) {
        return `${item.workType.name} stays at ${item.progressPct}%: that was said after this work was done.`;
    }
    return Number(pct) < item.progressPct ? `That is lower than the ${item.progressPct}% it is at now. Save it if that's right.` : null;
}
