import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type Jobs = Schemas["JobPositionsResponse"];
export type JobSummary = Schemas["JobPositionSummaryResponse"];
export type Job = Schemas["JobPositionResponse"];
export type JobInput = Schemas["JobPositionRequest"];
export type JobStatus = Schemas["JobPositionStatus"];
export type Workplace = Schemas["JobWorkplace"];
export type ContractType = Schemas["JobContractType"];
export type PortfolioRule = Schemas["JobPortfolioRule"];
export type Applications = Schemas["JobApplicationsResponse"];
export type Application = Schemas["JobApplicationResponse"];
export type ApplicationStatus = Schemas["JobApplicationStatus"];
export type RightToWork = NonNullable<Schemas["RightToWork"]>;
type CvLink = Schemas["CvLinkResponse"];

const JOBS = "/talent/jobs";
const APPLICATIONS = "/talent/applications";

/** Every job, newest first, with how many applied; the general pool's counts; whether the caller may change them. */
export function useJobs() {
    return useQuery({
        queryKey: keys.talent.jobs,
        queryFn: async () => (await http.get<Jobs>(JOBS)).data,
    });
}

export function useJob(id: number) {
    return useQuery({
        queryKey: keys.talent.job(id),
        queryFn: async () => (await http.get<Job>(`${JOBS}/${id}`)).data,
    });
}

/** A job and its counts changed: the list, the job, and the people listed under it. */
function useJobsChanged() {
    const invalidate = useInvalidate();
    return () => void invalidate(keys.talent.jobs, keys.talent.applications.all);
}

/** A new job (a draft), or the whole of an existing one, requirements included. */
export function useSaveJob(id: number | null) {
    const changed = useJobsChanged();
    return useMutation({
        mutationFn: async (body: JobInput) => (id == null ? await http.post<Job>(JOBS, body) : await http.put<Job>(`${JOBS}/${id}`, body)).data,
        onSuccess: changed,
    });
}

/** Opening a job onto the careers page, or closing it. */
export function useJobState(id: number) {
    const changed = useJobsChanged();
    return useMutation({
        mutationFn: async (to: "open" | "close") => (await http.post<Job>(`${JOBS}/${id}/${to}`)).data,
        onSuccess: changed,
    });
}

/** Only a job nobody applied to; one with applications is closed instead. */
export function useDeleteJob(id: number) {
    const changed = useJobsChanged();
    return useMutation({
        mutationFn: async () => { await http.delete(`${JOBS}/${id}`); },
        onSuccess: changed,
    });
}

/** One job's applications, or the general pool's (no job), newest first. */
export function useApplications(jobId: number | null) {
    return useQuery({
        queryKey: keys.talent.applications.list(jobId),
        queryFn: async () => (await http.get<Applications>(APPLICATIONS, { params: jobId == null ? {} : { jobId } })).data,
        placeholderData: keepPreviousData,
    });
}

export function useApplication(id: number) {
    return useQuery({
        queryKey: keys.talent.applications.one(id),
        queryFn: async () => (await http.get<Application>(`${APPLICATIONS}/${id}`)).data,
    });
}

/**
 * The CV itself, read through its five-minute link and kept while its window is open. A Word file isn't read: it
 * can't be shown here, so it is downloaded instead (`downloadCv`).
 */
export function useCv(id: number, enabled: boolean) {
    return useQuery({
        queryKey: keys.talent.cv(id),
        queryFn: async () => {
            const link = (await http.get<CvLink>(`${APPLICATIONS}/${id}/cv`)).data;
            const response = await fetch(link.url);
            if (!response.ok) throw new Error("The CV couldn't be loaded. Try again.");
            return response.blob();
        },
        enabled,
        staleTime: Infinity,
        gcTime: 0,
        retry: false,
    });
}

/** Downloads the CV through a fresh link: the API serves a Word file as an attachment, so the page stays where it is. */
export async function downloadCv(id: number) {
    const link = (await http.get<CvLink>(`${APPLICATIONS}/${id}/cv`)).data;
    const a = document.createElement("a");
    a.href = link.url;
    document.body.appendChild(a);
    a.click();
    a.remove();
}

/** Moving someone on: only a person does it. Not selected may tell them, once (the API sends it before saving). */
export function useSetStatus(id: number) {
    const changed = useJobsChanged();
    return useMutation({
        mutationFn: async (body: { status: ApplicationStatus; tellApplicant: boolean }) =>
            (await http.put<Application>(`${APPLICATIONS}/${id}/status`, body)).data,
        onSuccess: changed,
    });
}

export function useSetNote(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (note: string | null) => (await http.put<Application>(`${APPLICATIONS}/${id}/note`, { note })).data,
        onSuccess: () => { void invalidate(keys.talent.applications.all); },
    });
}

/** Puts someone forward for another job, with the same CV and answers. */
export function useConsider(id: number) {
    const changed = useJobsChanged();
    return useMutation({
        mutationFn: async (jobId: number) => (await http.post<Application>(`${APPLICATIONS}/${id}/consider`, { jobId })).data,
        onSuccess: changed,
    });
}

/** The person, every application and every CV, for good. */
export function useDeleteApplicant() {
    const changed = useJobsChanged();
    return useMutation({
        mutationFn: async (applicantId: number) => { await http.delete(`/talent/applicants/${applicantId}`); },
        onSuccess: changed,
    });
}

export type AddedPerson = { jobId: number | null; name: string; email: string; phone: string; city: string; country: string; heardFrom: string; cv: File };

/** Someone whose CV came another way (an email, a referral): they get no email. */
export function useAddApplication() {
    const changed = useJobsChanged();
    return useMutation({
        mutationFn: async ({ person, onProgress }: { person: AddedPerson; onProgress?: (fraction: number) => void }) => {
            const form = new FormData();
            if (person.jobId != null) form.append("jobId", String(person.jobId));
            for (const field of ["name", "email", "phone", "city", "country", "heardFrom"] as const) {
                if (person[field].trim()) form.append(field, person[field].trim());
            }
            form.append("cv", person.cv);
            return (await http.post<Application>(APPLICATIONS, form, {
                onUploadProgress: onProgress && ((e) => onProgress(e.total ? e.loaded / e.total : 0)),
            })).data;
        },
        onSuccess: changed,
    });
}
