import Panel from "@/shared/components/Data/Panel";
import { siteWarningWords } from "../../shared/projects/siteWarnings";
import type { SiteProgress } from "./siteProgressApi";

/** What the site's lead is warned about, as the bell says it: near or passed deadlines, work behind its plan, work gone quiet. */
export default function SiteWarnings({ warnings }: { warnings: SiteProgress["warnings"] }) {
    return (
        <Panel className="mt" title="Needs attention">
            <ul className="wi-warnings" aria-label="Needs attention">
                {warnings.map((w) => {
                    const words = siteWarningWords(w.workType ?? "The site", { ...w, warning: w.kind });
                    return (
                        <li key={`${w.kind}-${w.workItemId ?? "site"}`}>
                            <b className={w.kind === "deadline_passed" ? "down" : undefined}>{words.text}</b>
                            <span className="muted">{words.sub}</span>
                        </li>
                    );
                })}
            </ul>
        </Panel>
    );
}
