import { PageHead } from "@/shared/components/Data/Panel";
import CompanyPeople from "../company/people/CompanyPeople";

/** The Social media area's staff: admins who look after the company's social media and nothing else. */
export default function SocialStaffPage() {
    return (
        <div className="page">
            <PageHead title="Staff" sub="The people who look after social media. Anyone else can be given its permissions from their profile." />
            <CompanyPeople domain="social" />
        </div>
    );
}
