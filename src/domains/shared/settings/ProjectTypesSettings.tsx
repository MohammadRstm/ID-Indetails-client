import { keys } from "@/api/keys";
import { useProjectTypes } from "../projectTypes/projectTypesApi";
import TypeListPanel from "./TypeListPanel";
import type { TypeList } from "./typeListApi";

/** Shown on every project, and in the mark on the Ads page. */
const LIST: TypeList = { path: "/project-types", listKey: keys.projectTypes.all, shownIn: [keys.projects.all, keys.social.ads.suggestions] };

/**
 * The company's project types (Villa, Apartment building, Interior…): one list for every business, picked on a project
 * to say what kind of work it is, so the Ads page can tell what the company mostly gets. Only whoever manages the
 * company's settings (a super admin) sees it.
 */
export default function ProjectTypesSettings() {
    return (
        <TypeListPanel list={LIST} types={useProjectTypes(true)} words={{
            title: "Project types",
            sub: "What kind of work a project is. One list for every business, shown in this order on the project form.",
            what: "the project types",
            example: "e.g. Villa",
            unused: "No project has it yet.",
            none: "No project types yet",
            addFirst: "Add the first one: projects can then be given it.",
        }} />
    );
}
