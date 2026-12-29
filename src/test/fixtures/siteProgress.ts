import { http, HttpResponse } from "msw";
import type { Schemas } from "@/api/types";

/*
 * The lobby's progress by work type (project 7, 27 June to 27 December 2026) as the API works it out on 30 September
 * 2026: four work types counting equally, one on plan, one behind, one late and one with no start yet.
 */

const karim = { id: 10, name: "Karim Jaber" };
const item = (
    id: number, name: string, progressPct: number, state: Schemas["WorkItemState"], deadline: string, daysLeft: number,
    rest: Partial<Schemas["SiteWorkItemResponse"]> = {},
): Schemas["SiteWorkItemResponse"] => ({
    id, workType: { id, name, archived: false }, progressPct, state, deadline, daysLeft, weight: 0.25, startsOn: "2026-07-01", startedOn: "2026-07-01",
    plannedPct: 60, lastReport: { at: "2026-09-20T08:00:00Z", by: karim, kind: "correction" }, ...rest,
});

const progress: Schemas["SiteProgressResponse"] = {
    projectId: 7, progressPct: 33, isSetUp: true, equalWeights: true, startDate: "2026-06-27", deadline: "2026-12-27", daysLeft: 88, canManage: true, canChange: true,
    items: [
        item(1, "HVAC", 60, "on_track", "2026-11-30", 61),
        item(2, "Paint", 52, "late", "2026-09-25", -5, { plannedPct: 100 }),
        item(3, "Wood work", 20, "behind", "2026-11-28", 59),
        item(4, "Furniture", 0, "not_started", "2026-12-27", 88, {
            startsOn: null, startedOn: null, plannedPct: null, lastReport: { at: "2026-07-02T08:00:00Z", by: karim, kind: "start" },
        }),
    ],
    warnings: [],
};

export const siteProgress = {
    /** For whoever sets it up and corrects it. */
    managed: progress,
    /** For everyone else who sees the site. */
    seen: { ...progress, canManage: false, canChange: false },
    /** Before anyone picked its work types: it keeps the percentage it had. */
    notSetUp: { ...progress, isSetUp: false, equalWeights: false, items: [] },
    /** What its lead is warned about, on the lobby as it is. */
    warnings: [
        { kind: "deadline_passed", workItemId: 2, workType: "Paint", day: "2026-09-25", days: 5, progressPct: 52, plannedPct: 100 },
        { kind: "behind", workItemId: 3, workType: "Wood work", day: "2026-11-28", days: 59, progressPct: 20, plannedPct: 60 },
        { kind: "quiet", workItemId: 3, workType: "Wood work", day: "2026-09-20", days: 10, progressPct: 20, plannedPct: 60 },
    ] satisfies Schemas["SiteWarningResponse"][],
    history: {
        reports: [
            { workItemId: 1, kind: "start", at: "2026-07-02T08:00:00Z", progressPct: 10, previousPct: null, by: karim, reason: null },
            { workItemId: 4, kind: "start", at: "2026-07-02T08:00:00Z", progressPct: 0, previousPct: null, by: karim, reason: null },
            { workItemId: 1, kind: "correction", at: "2026-09-20T08:00:00Z", progressPct: 60, previousPct: 10, by: { id: 12, name: "Rami Daher" }, reason: "Ducts are up on both floors." },
        ],
        overall: [{ at: "2026-07-02T08:00:00Z", progressPct: 12 }, { at: "2026-09-20T08:00:00Z", progressPct: 33 }],
    } satisfies Schemas["SiteProgressHistoryResponse"],
    workTypes: [
        { id: 1, name: "HVAC", position: 1, archived: false, inUse: true },
        { id: 2, name: "Paint", position: 2, archived: false, inUse: true },
        { id: 3, name: "Wood work", position: 3, archived: false, inUse: true },
        { id: 4, name: "Furniture", position: 4, archived: false, inUse: true },
        { id: 5, name: "Glass and doors", position: 5, archived: false, inUse: false },
    ] satisfies Schemas["WorkTypeResponse"][],
};

export const workTypesHandler = http.get("/api/work-types", () => HttpResponse.json(siteProgress.workTypes));

export const siteProgressHandlers = [
    workTypesHandler,
    http.get("/api/projects/:id/work-items", () => HttpResponse.json(siteProgress.managed)),
    http.get("/api/projects/:id/work-items/history", () => HttpResponse.json(siteProgress.history)),
];
