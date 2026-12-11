import { http, HttpResponse, type RequestHandler } from "msw";
import type { Application, ApplicationStatus, Job, JobInput, Jobs, JobSummary } from "./talentApi";

/** What the Talent tests share: the API's shapes as small builders, and an API that answers what a test puts in it. */

export const summaryOf = (id: number, change: Partial<JobSummary> = {}): JobSummary => ({
    id, title: `Job ${id}`, slug: `job-${id}`, city: "Beirut", country: "Lebanon", workplace: "on_site", contractType: "full_time",
    status: "open", takingApplications: true, applications: 0, newApplications: 0, closesOn: null, openedAt: "2026-12-01T09:00:00Z", closedAt: null,
    ownerId: 1, ownerName: "Rana", ...change,
});

export const jobOf = (id: number, change: Partial<JobSummary> = {}, more: Partial<Job> = {}): Job => ({
    summary: summaryOf(id, change), description: "Run our residential sites from the slab to the keys.", payMin: null, payMax: null, payCurrency: null,
    payShown: false, portfolio: "optional", revision: 1, createdAt: "2026-11-30T09:00:00Z", updatedAt: null,
    requirements: [{ id: 11, text: "Five years on residential sites", mustHave: true }, { id: 12, text: "AutoCAD", mustHave: false }],
    ...more,
});

/** Nour Haddad, new, who applied to job 1 with a PDF, unless a test says otherwise. */
export const applicationOf = (id: number, change: Partial<Application> = {}): Application => ({
    id, applicantId: 100 + id, name: "Nour Haddad", email: "nour@mail.test", phone: "+96170000111", city: "Beirut", country: "Lebanon",
    jobId: 1, jobTitle: "Site engineer", status: "new", statusChangedAt: null, source: null, staffAdded: false, heardFrom: "A friend",
    rightToWork: "yes", earliestStart: "2027-01-04", expectedPay: 1500, expectedPayCurrency: "USD", portfolioUrl: "https://nour.example/work",
    keepForFuture: true, deleteAfter: null, note: null, notSelectedEmailedAt: null, submittedAt: "2026-12-09T08:30:00Z",
    cvName: "nour-cv.pdf", cvType: "application/pdf", cvSize: 240_000, otherApplications: [],
    ...change,
});

type Box = {
    jobs: Jobs;
    job: Job;
    applications: Application[];
    canManage: boolean;
    asked: (string | null)[];
    saved: { method: string; body: JobInput }[];
    states: string[];
    statuses: { id: number; body: { status: ApplicationStatus; tellApplicant: boolean } }[];
    notes: { id: number; note: string | null }[];
    considered: { id: number; jobId: number }[];
    deleted: string[];
    /** The content type of each person added by hand (the form's fields are read where it is built). */
    added: string[];
    cvLinks: number;
    /** An error the next open or close answers with. */
    stateError?: { status: number; code: string; message: string };
};

/**
 * Two jobs (Site engineer, open with two people; Interior designer, a draft), the general pool, and the applications of
 * whichever list is asked for, with every write kept in `box`.
 */
export function liveTalent(change: Partial<Box> = {}) {
    const box: Box = {
        jobs: {
            canManage: change.canManage ?? true, generalApplications: 1, newGeneralApplications: 1,
            jobs: [
                summaryOf(1, { title: "Site engineer", applications: 2, newApplications: 1, closesOn: "2027-01-31" }),
                summaryOf(2, { title: "Interior designer", status: "draft", takingApplications: false, openedAt: null, ownerName: null }),
            ],
        },
        job: jobOf(1, { title: "Site engineer", applications: 2, newApplications: 1, closesOn: "2027-01-31" }),
        applications: [
            applicationOf(1),
            applicationOf(2, { name: "Karim Aoun", email: "karim@mail.test", status: "interview", source: "linkedin", note: "Strong on site", cvName: "karim.docx",
                cvType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }),
            applicationOf(3, { name: "Lina Saab", email: "lina@mail.test", jobId: null, jobTitle: null, rightToWork: null, source: "staff", staffAdded: true }),
        ],
        canManage: true,
        asked: [], saved: [], states: [], statuses: [], notes: [], considered: [], deleted: [], added: [], cvLinks: 0,
        ...change,
    };
    const one = (id: number) => box.applications.find((a) => a.id === id)!;
    const handlers: RequestHandler[] = [
        http.get("/api/talent/jobs", () => HttpResponse.json(box.jobs)),
        http.get("/api/talent/jobs/:id", () => HttpResponse.json(box.job)),
        http.post("/api/talent/jobs", async ({ request }) => {
            const body = (await request.json()) as JobInput;
            box.saved.push({ method: "POST", body });
            box.job = jobOf(9, { title: body.title, status: "draft", takingApplications: false });
            return HttpResponse.json(box.job, { status: 201 });
        }),
        http.put("/api/talent/jobs/:id", async ({ request }) => {
            box.saved.push({ method: "PUT", body: (await request.json()) as JobInput });
            return HttpResponse.json(box.job);
        }),
        http.post("/api/talent/jobs/:id/:to", ({ params }) => {
            if (box.stateError) return HttpResponse.json({ type: "business_rule", errors: null, traceId: "t", ...box.stateError }, { status: box.stateError.status });
            box.states.push(String(params.to));
            return HttpResponse.json(box.job);
        }),
        http.delete("/api/talent/jobs/:id", ({ params }) => { box.deleted.push(`job ${params.id}`); return new HttpResponse(null, { status: 204 }); }),
        http.get("/api/talent/applications", ({ request }) => {
            const jobId = new URL(request.url).searchParams.get("jobId");
            box.asked.push(jobId);
            const applications = box.applications.filter((a) => (jobId == null ? a.jobId == null : a.jobId === Number(jobId)));
            return HttpResponse.json({ applications, canManage: box.canManage });
        }),
        http.get("/api/talent/applications/:id", ({ params }) => HttpResponse.json(one(Number(params.id)))),
        http.get("/api/talent/applications/:id/cv", () => {
            box.cvLinks++;
            return HttpResponse.json({ url: "https://store.test/cv/signed", expiresAt: "2026-12-10T10:05:00Z" });
        }),
        http.get("https://store.test/cv/signed", () => new HttpResponse(new Blob(["%PDF-1.7"], { type: "application/pdf" }))),
        http.put("/api/talent/applications/:id/status", async ({ params, request }) => {
            const body = (await request.json()) as Box["statuses"][number]["body"];
            const id = Number(params.id);
            box.statuses.push({ id, body });
            Object.assign(one(id), { status: body.status, notSelectedEmailedAt: body.tellApplicant ? "2026-12-10T10:00:00Z" : null });
            return HttpResponse.json(one(id));
        }),
        http.put("/api/talent/applications/:id/note", async ({ params, request }) => {
            const { note } = (await request.json()) as { note: string | null };
            box.notes.push({ id: Number(params.id), note });
            Object.assign(one(Number(params.id)), { note });
            return HttpResponse.json(one(Number(params.id)));
        }),
        http.post("/api/talent/applications/:id/consider", async ({ params, request }) => {
            const { jobId } = (await request.json()) as { jobId: number };
            box.considered.push({ id: Number(params.id), jobId });
            const created = applicationOf(50, { jobId, jobTitle: "Interior designer", status: "new" });
            box.applications.push(created);
            return HttpResponse.json(created, { status: 201 });
        }),
        http.delete("/api/talent/applicants/:id", ({ params }) => { box.deleted.push(`applicant ${params.id}`); return new HttpResponse(null, { status: 204 }); }),
        http.post("/api/talent/applications", ({ request }) => {
            box.added.push(request.headers.get("content-type") ?? "");
            const created = applicationOf(60, { name: "Sami Khoury", email: "sami@mail.test", source: "staff", staffAdded: true, jobId: null });
            box.applications.push(created);
            return HttpResponse.json(created, { status: 201 });
        }),
        // a job's place comes from the website's lists
        http.get("/api/website/places/countries", () => HttpResponse.json([{ code: "FR", name: "France" }, { code: "LB", name: "Lebanon" }])),
        http.get("/api/website/places/cities", ({ request }) => {
            const search = (new URL(request.url).searchParams.get("search") ?? "").toLowerCase();
            return HttpResponse.json([{ name: "Beirut", latitude: 33.88894, longitude: 35.49442, population: 1916100 }].filter((c) => c.name.toLowerCase().includes(search)));
        }),
        http.get("/api/website/places/cities-elsewhere", () => HttpResponse.json([])),
    ];
    return { box, handlers };
}
