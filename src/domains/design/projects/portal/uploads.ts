import type { QueryClient } from "@tanstack/react-query";
import { toApiError } from "@/api/errors";
import { Cancelled, endOnServer, newTransfer, transferFile, UPLOAD_LIMITS, UPLOAD_MS, type Transfer } from "@/shared/files/multipartUpload";
import type { PortalSection, PortalUsage } from "./contentApi";
import { applyFile, filesBase, refreshClientPortal, refreshFiles, refreshIfOutdated, type ProjectFile } from "./filesApi";

/*
 * The upload queue. It lives outside React, so uploads carry on when the person moves between sections, tabs or
 * pages, and each project's rows are shown again when they come back. A file goes in as one upload on the project's
 * files: start, links for its parts, each part sent straight to the file storage, then complete. A hero image for
 * the client portal goes the same way. The transport itself is shared (`shared/files/multipartUpload.ts`).
 */

export { UPLOAD_LIMITS, UPLOAD_MS };

/** Answers after which sending the file again can't help. */
const FINAL = ["portal_file_content_mismatch", "portal_file_type_not_allowed", "portal_content_read_only", "portal_project_not_eligible"];

/** A section of the project's files, or the client portal's hero image (which belongs to no section). */
export type UploadTarget = PortalSection | "hero";

export type UploadRow = {
    id: string;
    projectId: number;
    section: UploadTarget;
    name: string;
    size: number;
    /** Sending a new file for an existing card. */
    replacing: boolean;
    status: "waiting" | "sending" | "finishing" | "done" | "failed";
    /** Bytes the storage has taken so far. */
    sent: number;
    error: string | null;
    canRetry: boolean;
};

/** A hero image has no item: the client portal says which image is the hero. */
type Completed = { item: ProjectFile | null; usage: PortalUsage };

type Job = Transfer & {
    id: string;
    queryClient: QueryClient;
    projectId: number;
    section: UploadTarget;
    replaceItemId: number | null;
};

let rows: UploadRow[] = [];
const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();
let running = 0;
let watching = false;
/** Projects whose files are to be loaded again once their uploads are over. */
const refreshing = new Map<number, ReturnType<typeof setTimeout>>();
const BUSY: UploadRow["status"][] = ["waiting", "sending", "finishing"];

export function subscribeUploads(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export const uploadRows = () => rows;

/** Whether a project has files on their way, or its files are about to be loaded again (what they show isn't final). */
export const projectBusy = (projectId: number) =>
    refreshing.has(projectId) || rows.some((row) => row.projectId === projectId && BUSY.includes(row.status));

function emit() {
    listeners.forEach((listener) => listener());
}

function update(id: string, change: Partial<UploadRow>) {
    rows = rows.map((row) => (row.id === id ? { ...row, ...change } : row));
    emit();
}

function forget(id: string) {
    jobs.delete(id);
    rows = rows.filter((row) => row.id !== id);
    emit();
}

/** The browser asks before a tab with uploads under way is closed or reloaded. */
function watchLeaving() {
    if (watching) return;
    watching = true;
    window.addEventListener("beforeunload", (event) => {
        if (rows.some((row) => BUSY.includes(row.status))) event.preventDefault();
    });
}

// ---- what the person does ----

type NewUploads = {
    queryClient: QueryClient;
    projectId: number;
    section: UploadTarget;
    files: File[];
    /** The extensions the API accepts; any other file is refused here, before anything is sent. */
    accepted: string[];
    /** Sends the (one) file as the new file of this card. */
    replaceItemId?: number;
};

export function addUploads({ queryClient, projectId, section, files, accepted, replaceItemId }: NewUploads) {
    watchLeaving();
    for (const file of files) {
        const row: UploadRow = {
            id: crypto.randomUUID(), projectId, section, name: file.name, size: file.size, replacing: replaceItemId != null,
            status: "waiting", sent: 0, error: null, canRetry: false,
        };
        const refused = refusal(file, accepted, section);
        if (refused) {
            rows = [...rows, { ...row, status: "failed", error: refused }];
            continue;
        }
        jobs.set(row.id, {
            ...newTransfer(file, {
                base: filesBase(projectId),
                endedCode: "portal_upload_ended",
                incompleteCode: "portal_upload_incomplete",
                onSent: (sent) => {
                    const shown = rows.find((r) => r.id === row.id);
                    if (shown && percent(sent, shown.size) !== percent(shown.sent, shown.size)) update(row.id, { sent });
                },
                onStatus: (status) => update(row.id, { status }),
            }),
            id: row.id, queryClient, projectId, section, replaceItemId: replaceItemId ?? null,
        });
        rows = [...rows, row];
    }
    emit();
    pump();
}

function refusal(file: File, accepted: string[], target: UploadTarget): string | null {
    if (file.size === 0) return "This file is empty.";
    const dot = file.name.lastIndexOf(".");
    const extension = dot < 0 ? "" : file.name.slice(dot + 1).toLowerCase();
    if (accepted.includes(extension)) return null;
    const what = extension ? `.${extension} files` : "Files without an extension";
    return target === "hero" ? `${what} can't be the hero image. Use a JPG, PNG or WebP picture.` : `${what} can't be added to the project's files.`;
}

/** Tries a failed file again: what the storage already has is not sent twice. */
export function retryUpload(id: string) {
    const row = rows.find((r) => r.id === id);
    if (!row || row.status !== "failed" || !row.canRetry || !jobs.has(id)) return;
    update(id, { status: "waiting", error: null });
    pump();
}

/** Stops a file and takes it off the list; what the API holds for it is removed (and if that fails, it clears itself). */
export function cancelUpload(id: string) {
    const job = jobs.get(id);
    if (!job) return;
    const finishing = rows.find((row) => row.id === id)?.status === "finishing";
    job.cancelled = true;
    job.stop.abort();
    forget(id);
    if (job.upload) {
        // a cancel that came as the file was being completed may have come too late: the files are loaded again
        void endOnServer(job).then(() => {
            if (finishing) reload(job.queryClient, job.projectId);
        });
    }
}

/** Takes a failed file (or a refused one) off the list. */
export function dismissUpload(id: string) {
    const job = jobs.get(id);
    forget(id);
    if (job?.upload) void endOnServer(job);
}

/** Stops everything and empties the list (tests). */
export function resetUploads() {
    for (const job of jobs.values()) {
        job.cancelled = true;
        job.stop.abort();
    }
    jobs.clear();
    refreshing.forEach((timer) => clearTimeout(timer));
    refreshing.clear();
    rows = [];
    emit();
}

// ---- the work ----

function pump() {
    while (running < UPLOAD_LIMITS.files) {
        const next = rows.find((row) => row.status === "waiting" && jobs.has(row.id));
        if (!next) return;
        running++;
        update(next.id, { status: "sending" });
        void run(jobs.get(next.id)!);
    }
}

async function run(job: Job) {
    update(job.id, { sent: job.sent });
    try {
        const { section, replaceItemId, file } = job;
        const completed = await transferFile<Completed>(job, () =>
            section === "hero"
                ? { hero: true, fileName: file.name, size: file.size }
                : { section, fileName: file.name, size: file.size, replaceItemId });
        succeed(job, completed);
    } catch (error) {
        if (!job.cancelled && !(error instanceof Cancelled)) fail(job, error);
    } finally {
        running--;
        refreshWhenIdle(job);
        pump();
    }
}

/** The project's files, and what the client portal shows of them (its content and its preview). */
function reload(queryClient: QueryClient, projectId: number) {
    refreshFiles(queryClient, projectId);
}

/**
 * The counts and states of the files move with every file. They are loaded again once, when the project's last
 * file is over, not after each one.
 */
function refreshWhenIdle({ queryClient, projectId }: Job) {
    clearTimeout(refreshing.get(projectId));
    refreshing.set(projectId, setTimeout(() => {
        refreshing.delete(projectId);
        emit();
        // another file started meanwhile: the end of that one asks again
        if (rows.some((row) => row.projectId === projectId && BUSY.includes(row.status))) return;
        reload(queryClient, projectId);
    }, UPLOAD_MS.refresh));
    emit();
}

const percent = (sent: number, size: number) => Math.floor((sent / size) * 100);

function succeed(job: Job, { item, usage }: Completed) {
    if (job.cancelled) return;
    // (the client portal follows, its content and its preview: a new hero image, or a new file for one the client gets)
    if (item) applyFile(job.queryClient, job.projectId, item, usage);
    else refreshClientPortal(job.queryClient, job.projectId);
    jobs.delete(job.id);
    update(job.id, { status: "done", sent: job.file.size, error: null });
    setTimeout(() => forget(job.id), UPLOAD_MS.done);
}

function fail(job: Job, error: unknown) {
    const { code, message } = toApiError(error);
    // the API removed a file whose bytes weren't what its name said
    if (code === "portal_file_content_mismatch") job.upload = null;
    update(job.id, { status: "failed", error: message, canRetry: !FINAL.includes(code) });
    refreshIfOutdated(job.queryClient, job.projectId, error);
}
