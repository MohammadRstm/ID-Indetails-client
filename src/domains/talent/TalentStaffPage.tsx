import { PageHead } from "@/shared/components/Data/Panel";
import CompanyPeople from "../company/people/CompanyPeople";

/** The Talent area's staff: admins who look after the company's job openings and nothing else. */
export default function TalentStaffPage() {
    return (
        <div className="page">
            <PageHead title="Staff" sub="The people who look after hiring. Anyone else can be given its permissions from their profile." />
            <CompanyPeople domain="talent" />
        </div>
    );
}
