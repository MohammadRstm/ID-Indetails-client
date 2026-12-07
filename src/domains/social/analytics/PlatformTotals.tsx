import Panel from "@/shared/components/Data/Panel";
import { PlatformName } from "../PlatformLogo";
import type { PlatformTotals as Totals } from "./analyticsApi";
import { fmtFigure } from "./figures";

/** What the posts that went out in the span did, added up by the API for each platform. */
export default function PlatformTotals({ totals }: { totals: Totals[] }) {
    if (totals.length === 0) return null;
    return (
        <Panel title="By platform" sub="The posts that went out in this period, added up.">
            <div className="tbl-wrap">
                <table className="tbl">
                    <thead>
                        <tr><th>Platform</th><th className="r">Posts</th><th className="r">Reach</th><th className="r">Views</th><th className="r">Interactions</th></tr>
                    </thead>
                    <tbody>
                        {totals.map((t) => (
                            <tr key={t.platform}>
                                <td><PlatformName platform={t.platform} /></td>
                                <td className="r">{fmtFigure(t.posts)}</td>
                                <td className="r">{fmtFigure(t.reach)}</td>
                                <td className="r">{fmtFigure(t.views)}</td>
                                <td className="r">{fmtFigure(t.interactions)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Panel>
    );
}
