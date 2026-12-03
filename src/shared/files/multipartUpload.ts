import { toApiError } from "@/api/errors";
import { http } from "@/api/http";

/*
 * The transport of a large file's upload, shared by the project files queue and the social media library queue. A
 * file goes in as one upload: start, links for its parts, each part sent straight to the file storage, then complete.
 * The queues own what is shown and what happens when a file is done; this module only moves the bytes.
 */

export const UPLOAD_LIMITS = { files: 2, parts: 3, linkBatch: 100 };
/**
 * Waits in milliseconds, so a test can shorten them: between a part's tries, how long a finished row stays, and how
 * long after a queue's last file its list is loaded again.
 */
export const UPLOAD_MS = { retry: [1000, 3000, 9000], done: 2500, refresh: 800 };
/** Part links last about an hour; one older than this is asked for again before it is used. */
const LINK_LIFE_MS = 40 * 60_000;
const PART_TIMEOUT_MS = 30 * 60_000;

export type Started = { uploadId: number; partSize: number; partCount: number };

/** What a queue tells the transport about one upload, and what it hears back. */
export type TransferEnv = {
    /** The API path an upload's calls hang from: `${base}/uploads`, `${base}/uploads/{id}/parts`, and so on. */
    base: string;
    /** The error code of an upload the server ended (it starts again, once). */
    endedCode: string;
    /** The error code of a complete that found parts missing (they are sent again, once). */
    incompleteCode: string;
    /** The number of bytes the storage has taken so far, whenever it changes. */
    onSent: (sent: number) => void;
    /** The upload moves between sending its parts and finishing. */
    onStatus: (status: "sending" | "finishing") => void;
};

/** The state of one file on its way. A queue's job extends it. */
export type Transfer = {
    file: File;
    env: TransferEnv;
    clientToken: string;
    upload: Started | null;
    /** The parts the storage has confirmed. */
    done: Set<number>;
    /** How much of each part has gone (all of it once confirmed). */
    partBytes: Map<number, number>;
    sent: number;
    links: Map<number, { url: string; at: number }>;
    refreshing: Promise<void> | null;
    /** Stops what is in flight: a cancel, or a part that failed for good. */
    stop: AbortController;
    cancelled: boolean;
};

export function newTransfer(file: File, env: TransferEnv): Transfer {
    return {
        file, env, clientToken: crypto.randomUUID(), upload: null, done: new Set(), partBytes: new Map(), sent: 0,
        links: new Map(), refreshing: null, stop: new AbortController(), cancelled: false,
    };
}

/**
 * Runs one file from its start to its completion: an upload the server ended is made again from the start, once.
 * `body` is what the start is sent (without the client token, which the transport owns). Answers what complete said.
 */
export async function transferFile<T>(job: Transfer, body: () => object): Promise<T> {
    job.stop = new AbortController();
    let fresh = false;
    for (;;) {
        try {
            if (!job.upload) await startUpload(job, body());
            if (job.cancelled) {
                // cancelled while the upload was being made: it exists now, and is removed
                await endOnServer(job);
                throw new Cancelled();
            }
            await sendParts(job);
            return await finishUpload<T>(job);
        } catch (error) {
            if (error instanceof Cancelled) throw error;
            // an upload that ended on the server (expired, refused) is made again from the start, once
            if (job.cancelled || fresh || toApiError(error).code !== job.env.endedCode) throw error;
            fresh = true;
            restartTransfer(job);
        }
    }
}

/** A file cancelled before it was sent: nothing to report. */
export class Cancelled extends Error {}

export function restartTransfer(job: Transfer) {
    job.upload = null;
    job.clientToken = crypto.randomUUID();
    job.done.clear();
    job.partBytes.clear();
    job.links.clear();
    job.sent = 0;
    job.stop = new AbortController();
    job.env.onSent(0);
    job.env.onStatus("sending");
}

async function startUpload(job: Transfer, body: object) {
    const { data } = await call(job, () => http.post<Started>(`${job.env.base}/uploads`, { clientToken: job.clientToken, ...body }));
    job.upload = data;
}

const pending = (job: Transfer) => Array.from({ length: job.upload!.partCount }, (_, i) => i + 1).filter((n) => !job.done.has(n));

async function sendParts(job: Transfer) {
    const todo = pending(job);
    if (todo.length === 0) return;
    await linkParts(job, todo);
    let next = 0;
    const worker = async () => {
        while (next < todo.length) await sendPart(job, todo[next++]);
    };
    try {
        await Promise.all(Array.from({ length: Math.min(UPLOAD_LIMITS.parts, todo.length) }, worker));
    } catch (error) {
        // a part that failed for good fails the file: the parts still on their way are stopped
        job.stop.abort();
        throw error;
    }
}

/** Asks for the links of some parts, a batch at a time. */
async function linkParts(job: Transfer, numbers: number[]) {
    for (let i = 0; i < numbers.length; i += UPLOAD_LIMITS.linkBatch) {
        const { data } = await call(job, () =>
            http.post<{ parts: { partNumber: number; url: string }[] }>(
                `${job.env.base}/uploads/${job.upload!.uploadId}/parts`,
                { partNumbers: numbers.slice(i, i + UPLOAD_LIMITS.linkBatch) },
                { signal: job.stop.signal },
            ));
        for (const part of data.parts) job.links.set(part.partNumber, { url: part.url, at: Date.now() });
    }
}

/** New links for a part and the ones after it; parts waiting on the same answer share one request. */
function refreshLinks(job: Transfer, part: number): Promise<void> {
    job.refreshing ??= linkParts(job, [part, ...pending(job).filter((n) => n !== part)].slice(0, UPLOAD_LIMITS.linkBatch))
        .finally(() => { job.refreshing = null; });
    return job.refreshing;
}

async function sendPart(job: Transfer, part: number) {
    const { partSize } = job.upload!;
    const body = job.file.slice((part - 1) * partSize, Math.min(part * partSize, job.file.size));
    let failures = 0;
    let throttled = 0;
    for (;;) {
        for (let asked = 0; !hasLink(job, part); asked++) {
            if (asked > 1) throw new Error(`The API gave no link for part ${part}.`);
            await refreshLinks(job, part);
        }
        try {
            await put(job, part, job.links.get(part)!.url, body);
            job.done.add(part);
            progress(job, part, body.size);
            return;
        } catch (error) {
            if (job.stop.signal.aborted) throw error;
            progress(job, part, 0);
            const status = error instanceof PartFailed ? error.status : 0;
            if (status === 429) {
                // asked to slow down: that alone never fails the file
                await sleep(backoff(throttled++), job.stop.signal);
                continue;
            }
            if (failures >= UPLOAD_MS.retry.length) throw error;
            await sleep(UPLOAD_MS.retry[failures++], job.stop.signal);
            // a link the storage no longer accepts: ask for new ones
            if (status === 403) job.links.delete(part);
        }
    }
}

function hasLink(job: Transfer, part: number) {
    const link = job.links.get(part);
    return link != null && Date.now() - link.at <= LINK_LIFE_MS;
}

class PartFailed extends Error {
    status: number;
    constructor(status: number, part: number) {
        super(status === 0 ? `The connection dropped while sending part ${part}.` : `The file storage refused part ${part} (${status}).`);
        this.status = status;
    }
}

/**
 * One part, sent to the file storage with a plain request: no sign-in header (the link itself is the permission, and
 * the staff token must never reach another site) and no content type.
 */
function put(job: Transfer, part: number, url: string, body: Blob): Promise<void> {
    return new Promise((resolve, reject) => {
        const { signal } = job.stop;
        if (signal.aborted) return reject(new PartFailed(-1, part));
        const xhr = new XMLHttpRequest();
        // stopped by us: the answer doesn't wait for the browser's own "abort" event
        const abort = () => {
            xhr.abort();
            settle(new PartFailed(-1, part));
        };
        signal.addEventListener("abort", abort, { once: true });
        const settle = (error?: PartFailed) => {
            signal.removeEventListener("abort", abort);
            if (error) reject(error);
            else resolve();
        };
        xhr.upload.onprogress = (event) => progress(job, part, Math.min(event.loaded, body.size));
        xhr.onload = () => settle(xhr.status >= 200 && xhr.status < 300 ? undefined : new PartFailed(xhr.status, part));
        xhr.onerror = () => settle(new PartFailed(0, part));
        xhr.ontimeout = () => settle(new PartFailed(0, part));
        xhr.onabort = () => settle(new PartFailed(-1, part));
        xhr.open("PUT", url);
        xhr.timeout = PART_TIMEOUT_MS;
        xhr.send(body);
    });
}

function progress(job: Transfer, part: number, bytes: number) {
    job.sent += bytes - (job.partBytes.get(part) ?? 0);
    job.partBytes.set(part, bytes);
    job.env.onSent(job.sent);
}

async function finishUpload<T>(job: Transfer): Promise<T> {
    job.env.onStatus("finishing");
    for (let tries = 0; ; tries++) {
        try {
            const { data } = await call(job, () =>
                http.post<T>(`${job.env.base}/uploads/${job.upload!.uploadId}/complete`, undefined, { signal: job.stop.signal }));
            return data;
        } catch (error) {
            if (toApiError(error).code !== job.env.incompleteCode) throw error;
            if (tries > 0) {
                // still not whole: nothing is trusted any more, and a retry sends every part again
                job.done.clear();
                job.partBytes.clear();
                job.sent = 0;
                throw error;
            }
            // the parts not confirmed are sent again, once
            await sleep(backoff(0), job.stop.signal);
            job.env.onStatus("sending");
            await sendParts(job);
            job.env.onStatus("finishing");
        }
    }
}

/** Tells the API the file is not coming. A failure is ignored: whatever it holds for an upload clears itself. */
export async function endOnServer(job: Transfer) {
    const uploadId = job.upload?.uploadId;
    if (uploadId == null) return;
    for (let n = 0; n <= UPLOAD_MS.retry.length; n++) {
        try {
            await http.delete(`${job.env.base}/uploads/${uploadId}`);
            return;
        } catch (error) {
            if (toApiError(error).status !== 429 || n === UPLOAD_MS.retry.length) return;
            await new Promise((resolve) => setTimeout(resolve, backoff(n)));
        }
    }
}

// ---- waiting ----

const backoff = (n: number) => UPLOAD_MS.retry[Math.min(n, UPLOAD_MS.retry.length - 1)];

/** Waits, and gives up at once when the upload is stopped. */
function sleep(ms: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        if (signal.aborted) return reject(new Error("The upload was stopped."));
        const stop = () => {
            clearTimeout(timer);
            reject(new Error("The upload was stopped."));
        };
        const timer = setTimeout(() => {
            signal.removeEventListener("abort", stop);
            resolve();
        }, ms);
        signal.addEventListener("abort", stop, { once: true });
    });
}

/** An API call of the flow. Asked to slow down (429), it waits and asks again, for as long as it takes. */
async function call<T>(job: Transfer, request: () => Promise<T>): Promise<T> {
    for (let n = 0; ; n++) {
        try {
            return await request();
        } catch (error) {
            if (toApiError(error).status !== 429) throw error;
            await sleep(backoff(n), job.stop.signal);
        }
    }
}
