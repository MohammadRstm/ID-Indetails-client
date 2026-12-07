import type { QueryClient } from "@tanstack/react-query";
import { toApiError } from "@/api/errors";
import { keys } from "@/api/keys";
import { Cancelled, endOnServer, newTransfer, transferFile, UPLOAD_LIMITS, UPLOAD_MS, type Transfer } from "@/shared/files/multipartUpload";
import { fmtBytes } from "@/shared/format/bytes";
import { ASSETS, VIDEO_EXTENSIONS, showUploaded, type SocialAsset } from "./libraryApi";

/*
 * The media library's upload queue. Like the project files one it lives outside React, so uploads carry on when the
 * person moves around, and the rows are shown again when they come back. Each picture or video goes in as one upload: start,
 * links for its parts, each part sent straight to the file storage, then complete (`shared/files/multipartUpload.ts`).
 * A finished item is put in the library's list at once; the API then prepares its working copy and thumbnail.
 */

/** Answers after which sending the file again can't help. */
const FINAL = ["social_file_content_mismatch", "social_file_type_not_allowed", "social_file_too_large"];

export type UploadRow = {
    id: string;
    name: string;
    size: number;
    status: "waiting" | "sending" | "finishing" | "done" | "failed";
    /** Bytes the storage has taken so far. */
    sent: number;
    error: string | null;
    canRetry: boolean;
};

type Job = Transfer & { id: string; queryClient: QueryClient };

/** What the API accepts, from the library's answer: any other file is refused here, before anything is sent. */
export type Accepts = { extensions: string[]; maxBytes: number; /** The largest video; 0 while the server takes none. */ maxVideoBytes: number };

let rows: UploadRow[] = [];
const jobs = new Map<string, Job>();
const listeners = new Set<() => void>();
let running = 0;
let watching = false;
const BUSY: UploadRow["status"][] = ["waiting", "sending", "finishing"];

export function subscribeUploads(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export const uploadRows = () => rows;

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

const percent = (sent: number, size: number) => Math.floor((sent / size) * 100);

// ---- what the person does ----

export function addUploads(queryClient: QueryClient, files: File[], accepts: Accepts) {
    watchLeaving();
    for (const file of files) {
        const row: UploadRow = { id: crypto.randomUUID(), name: file.name, size: file.size, status: "waiting", sent: 0, error: null, canRetry: false };
        const refused = refusal(file, accepts);
        if (refused) {
            rows = [...rows, { ...row, status: "failed", error: refused }];
            continue;
        }
        jobs.set(row.id, {
            ...newTransfer(file, {
                base: ASSETS,
                endedCode: "social_upload_ended",
                incompleteCode: "social_upload_incomplete",
                onSent: (sent) => {
                    const shown = rows.find((r) => r.id === row.id);
                    if (shown && percent(sent, shown.size) !== percent(shown.sent, shown.size)) update(row.id, { sent });
                },
                onStatus: (status) => update(row.id, { status }),
            }),
            id: row.id, queryClient,
        });
        rows = [...rows, row];
    }
    emit();
    pump();
}

function refusal(file: File, { extensions, maxBytes, maxVideoBytes }: Accepts): string | null {
    if (file.size === 0) return "This file is empty.";
    const dot = file.name.lastIndexOf(".");
    const extension = dot < 0 ? "" : file.name.slice(dot + 1).toLowerCase();
    const video = VIDEO_EXTENSIONS.includes(extension);
    if (video && maxVideoBytes === 0) return "Videos aren't set up on the server yet, so only pictures can be added. Ask your administrator.";
    if (!extensions.includes(extension)) return maxVideoBytes > 0 ? "The library takes JPEG, PNG and WebP pictures, and MP4 and MOV videos." : "The library takes JPEG, PNG and WebP pictures.";
    const largest = video ? maxVideoBytes : maxBytes;
    if (file.size > largest) return `A ${video ? "video" : "picture"} can be at most ${fmtBytes(largest)}.`;
    return null;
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
        // a cancel that came as the file was being completed may have come too late: the list is loaded again
        void endOnServer(job).then(() => {
            if (finishing) void job.queryClient.invalidateQueries({ queryKey: keys.social.assets.lists });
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
        const { file } = job;
        const asset = await transferFile<SocialAsset>(job, () => ({ fileName: file.name, size: file.size }));
        if (job.cancelled) return;
        showUploaded(job.queryClient, asset);
        jobs.delete(job.id);
        update(job.id, { status: "done", sent: file.size, error: null });
        setTimeout(() => forget(job.id), UPLOAD_MS.done);
    } catch (error) {
        if (!job.cancelled && !(error instanceof Cancelled)) fail(job, error);
    } finally {
        running--;
        pump();
    }
}

function fail(job: Job, error: unknown) {
    const { code, message } = toApiError(error);
    // the API removed a file whose bytes weren't what its name said
    if (code === "social_file_content_mismatch") job.upload = null;
    update(job.id, { status: "failed", error: message, canRetry: !FINAL.includes(code) });
}
