import { useSearchParams } from "react-router";
import { PageHead } from "@/shared/components/Data/Panel";
import Select from "@/shared/components/Forms/Select";
import { useJobs } from "../talentApi";
import { jobState } from "../talentLabels";
import ApplicantsTable from "./ApplicantsTable";

/**
 * The people who applied: those who'd like to work with the company with no job in mind (the general pool), or any
 * job's, chosen at the top (?job=12).
 */
export default function ApplicantsPage() {
    const [params, setParams] = useSearchParams();
    const jobs = useJobs().data;
    const asked = Number(params.get("job"));
    const job = jobs?.jobs.find((j) => j.id === asked);
    const jobId = Number.isInteger(asked) && asked > 0 ? asked : null;
    const choose = (value: string) => {
        if (value) params.set("job", value);
        else params.delete("job");
        setParams(params, { replace: true });
    };

    return (
        <div className="page">
            <PageHead title="Applicants" sub="People who'd like to work with the company with no job in mind, and those who applied to each job."
                actions={
                    <Select className="select" style={{ width: 280 }} aria-label="Applied to" value={jobId == null ? "" : String(jobId)} onChange={choose} searchable
                        options={[
                            { value: "", label: `General applications${jobs ? ` (${jobs.generalApplications})` : ""}` },
                            ...(jobs?.jobs ?? []).map((j) => ({ value: String(j.id), label: `${j.title} · ${jobState(j).label} (${j.applications})` })),
                        ]} />
                } />
            <ApplicantsTable key={jobId ?? "general"} jobId={jobId} jobTitle={jobId == null ? null : job?.title ?? null} />
        </div>
    );
}
