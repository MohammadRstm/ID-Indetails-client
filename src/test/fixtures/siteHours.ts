import { http, HttpResponse } from "msw";
import type { Schemas } from "@/api/types";
import { projectWork } from "./project";
import { work } from "./work";

/*
 * Hours on the lobby (project 7), logged by Jad (the hybrid persona): an hour of painting, up to 45%.
 */

const lobby = { id: 7, title: "Achrafieh Towers lobby", code: "", icon: "building", tint: "#0C6B69", domain: "execution" };
const jad = { id: 10, name: "Jad Test" };

const entry = {
    ...work.day.entries[0], id: 501, person: jad, project: lobby, description: "Second coat in the lift hall",
    // in the gap the fixtures' day leaves between its entries
    startedAt: "2026-09-28T12:40:00Z", endedAt: "2026-09-28T13:40:00Z", minutes: 60, overtimeMinutes: 0, createdAt: "2026-09-28T13:45:00Z",
    canEdit: true, workItemId: 2, workType: "Paint", progressPct: 45,
} as Schemas["WorkEntryResponse"];

const contributor: Schemas["ProjectWorkResponse"]["contributors"][number] = {
    ...projectWork.work.contributors[0], userId: jad.id, name: jad.name, entries: 1, minutes: 60, overtimeMinutes: 0, sharePct: 100,
    lastStartedAt: entry.startedAt, labourCost: null,
};

export const siteHours = {
    entry,
    /** The sites Jad logs on: the lobby, and one whose work types nobody picked yet. */
    mySites: [
        { ...work.myProjects[0], ...lobby, clientName: null, status: "active", acceptsWork: true, myMinutes: 60, myLastStartedAt: entry.startedAt, contributors: [jad], lastActivity: null },
        { ...work.myProjects[0], ...lobby, id: 9, title: "Dbayeh offices", clientName: null, status: "active", acceptsWork: false, myMinutes: 0, myLastStartedAt: null, contributors: [], lastActivity: null },
    ] as Schemas["MyProjectResponse"][],
    /** What whoever sees the hours of sites gets. */
    work: {
        ...projectWork.work, projectId: 7, contributorCount: 1, entryCount: 1, totalMinutes: 60, totalOvertimeMinutes: 0, lastStartedAt: entry.startedAt,
        contributors: [contributor],
    } as Schemas["ProjectWorkResponse"],
    none: {
        ...projectWork.work, projectId: 7, contributorCount: 0, entryCount: 0, totalMinutes: 0, totalOvertimeMinutes: 0, lastStartedAt: null, contributors: [],
    } as Schemas["ProjectWorkResponse"],
    contributor: {
        ...projectWork.contributor, projectId: 7, person: jad, minutes: 60, overtimeMinutes: 0, entries: 1, sharePct: 100, recentEntries: [entry],
    } as Schemas["ProjectContributorDetailResponse"],
};

/** Someone's sites on Execution, and nothing for a question about Design: that is left to the other handlers. */
export const mySitesHandler = http.get("/api/me/projects", ({ request }) =>
    (new URL(request.url).searchParams.get("domain") === "execution" ? HttpResponse.json(siteHours.mySites) : undefined));

/** A site nobody logged on yet. */
export const noSiteHoursHandler = http.get("/api/projects/:id/work", () => HttpResponse.json(siteHours.none));
