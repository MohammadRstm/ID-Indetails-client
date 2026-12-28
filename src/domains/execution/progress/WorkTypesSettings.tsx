import { keys } from "@/api/keys";
import TypeListPanel from "../../shared/settings/TypeListPanel";
import type { TypeList } from "../../shared/settings/typeListApi";
import { useWorkTypes } from "./siteProgressApi";

const LIST: TypeList = { path: "/work-types", listKey: keys.workTypes.all, shownIn: [keys.projects.all, keys.activity.all] };

/** Execution's Settings › Projects: the kinds of work a site may have (HVAC, Paint…), for whoever follows the sites' progress. */
export default function WorkTypesSettings() {
    return (
        <TypeListPanel list={LIST} types={useWorkTypes(true)} words={{
            title: "Work types",
            sub: "The kinds of work a site is made of. A site's owner picks the ones it has, and its progress comes from them.",
            what: "the work types",
            example: "e.g. Paint",
            unused: "No site has it yet.",
            none: "No work types yet",
            addFirst: "Add the first one: sites can then be set up with it.",
        }} />
    );
}
