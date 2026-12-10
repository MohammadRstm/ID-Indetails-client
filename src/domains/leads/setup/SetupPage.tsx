import { useState } from "react";
import { loadFailed } from "@/api/queryState";
import Panel, { PageHead } from "@/shared/components/Data/Panel";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { ChipGroup } from "@/shared/components/Forms/Filters";
import { fmtDateY } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import type { IconName } from "@/shared/icons/icons";
import { clickable } from "@/shared/utils/clickable";
import { LEAD_INTENT, languageName, useLeadSearchProfile, useObjectives, type Objective, type Profile } from "../leadSearchApi";
import ObjectiveWindow from "./ObjectiveWindow";
import ProfileWindow from "./ProfileWindow";
import { WINDOW } from "./setupForm";

type Show = "active" | "off" | "review" | "all";

/**
 * Lead Search's Setup page (lead_search:view): the company profile and the objectives, the only things a search is
 * given. With lead_search:run (the API's canEdit) the profile is edited, and objectives added, changed, switched off or
 * marked high value. The Arabic objectives carry a "needs review" mark until a native speaker has read them.
 */
export default function SetupPage() {
    const profile = useLeadSearchProfile();
    return (
        <div className="page">
            <PageHead title="Setup" sub="What every search is given: the company profile and the objectives. Both are sent to the search providers." />
            {loadFailed(profile) ? <LoadError error={profile.error} retry={() => profile.refetch()} what="the profile" />
                : !profile.data ? <SkeletonLines lines={8} />
                    : (
                        <>
                            <ProfilePanel profile={profile.data} />
                            <ObjectivesPanel profile={profile.data} />
                        </>
                    )}
        </div>
    );
}

/**
 * The profile read top to bottom: what the company does, then where it works and what it offers, then who a search looks
 * for and what it passes over. Every list item stands on its own line or tag, never run together in a sentence.
 */
function ProfilePanel({ profile }: { profile: Profile }) {
    const [editing, setEditing] = useState(false);
    return (
        <Panel title="Company profile"
            sub={`Last changed ${fmtDateY(profile.updatedAt)}${profile.updatedBy ? ` by ${profile.updatedBy.name}` : ""}.`}
            tools={profile.canEdit && <button type="button" className="btn btn-sm" onClick={() => setEditing(true)}><Icon name="edit" />Edit</button>}>
            <div className="lp-profile">
                <section aria-labelledby="lp-does">
                    <h3 id="lp-does" className="label">What the company does</h3>
                    <p className="lp-lead">{profile.description}</p>
                </section>
                <div className="grid g-2">
                    <section aria-labelledby="lp-markets">
                        <h3 id="lp-markets" className="label">Markets</h3>
                        {profile.markets.length === 0 ? <p className="muted">None</p> : (
                            <ul className="lp-markets">
                                {profile.markets.map((m) => (
                                    <li key={m.code}>
                                        <span><b>{m.name}</b> <span className="muted">{m.code}</span></span>
                                        <span className="lp-tags">{m.languages.map((l) => <span key={l} className="badge">{languageName(l)}</span>)}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                    <div className="lp-profile">
                        <Tags id="lp-services" title="Services" items={profile.services} />
                        <Tags id="lp-kinds" title="Kinds of project" items={profile.projectTypes} />
                        <section aria-labelledby="lp-pages">
                            <h3 id="lp-pages" className="label">Pages a search checks</h3>
                            <p><b className="lp-num">{profile.pagesToCheck}</b></p>
                            <p className="hint">The best pages a search finds are read and checked. Each one costs, so fewer pages cost less.</p>
                        </section>
                    </div>
                </div>
                <div className="grid g-3">
                    <Points id="lp-clients" title="Clients it looks for" items={profile.idealClients} icon="target" />
                    <Points id="lp-signs" title="Signs of work" items={profile.signals} icon="check" />
                    <Points id="lp-out" title="Left out" items={profile.exclusions} icon="x" out />
                </div>
            </div>
            {editing && <ProfileWindow profile={profile} onClose={() => setEditing(false)} />}
        </Panel>
    );
}

function Tags({ id, title, items }: { id: string; title: string; items: string[] }) {
    return (
        <section aria-labelledby={id}>
            <h3 id={id} className="label">{title}</h3>
            {items.length === 0 ? <p className="muted">None</p>
                : <ul className="lp-tags">{items.map((item) => <li key={item} className="badge">{firstUpper(item)}</li>)}</ul>}
        </section>
    );
}

function Points({ id, title, items, icon, out = false }: { id: string; title: string; items: string[]; icon: IconName; out?: boolean }) {
    return (
        <section className="lp-box" aria-labelledby={id}>
            <h3 id={id} className="label">{title}</h3>
            {items.length === 0 ? <p className="muted">None</p> : (
                <ul className={out ? "lp-points out" : "lp-points"}>
                    {items.map((item) => <li key={item}><Icon name={icon} /><span>{firstUpper(item)}</span></li>)}
                </ul>
            )}
        </section>
    );
}

function firstUpper(text: string) {
    return text.charAt(0).toUpperCase() + text.slice(1);
}

function ObjectivesPanel({ profile }: { profile: Profile }) {
    const query = useObjectives();
    const [show, setShow] = useState<Show>("active");
    const [open, setOpen] = useState<Objective | "new" | null>(null);
    const items = query.data?.items ?? [];
    const count = (s: Show) => items.filter((o) => shows(o, s)).length;
    const listed = items.filter((o) => shows(o, show));

    return (
        <Panel className="mt" title="Objectives" sub="What a search looks for: one kind of opportunity in one market and language, with its queries."
            tools={query.data?.canEdit && <button type="button" className="btn btn-sm" onClick={() => setOpen("new")}><Icon name="plus" />Add an objective</button>}>
            {loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the objectives" />
                : !query.data ? <SkeletonLines lines={6} /> : (
                    <>
                        <div className="filters">
                            <ChipGroup value={show} onChange={setShow} aria-label="Objectives shown" options={[
                                { value: "active", label: "Active", count: count("active") },
                                { value: "review", label: "Needs review", count: count("review") },
                                { value: "off", label: "Switched off", count: count("off") },
                                { value: "all", label: "All", count: items.length },
                            ]} />
                        </div>
                        {listed.length === 0 ? <p className="muted">No objective here.</p> : (
                            <div className="tbl-wrap">
                                <table className="tbl tbl-min">
                                    <thead>
                                        <tr><th>Code</th><th>Market</th><th>Language</th><th>Category</th><th>Looks for</th><th>Intent</th><th /></tr>
                                    </thead>
                                    <tbody>
                                        {listed.map((o) => (
                                            <tr key={o.id} className="click" {...clickable(() => setOpen(o))}>
                                                <td className="nowrap"><b>{o.code}</b></td>
                                                <td className="nowrap">{o.market}{o.city && <span className="muted"> · {o.city}</span>}</td>
                                                <td className="nowrap">{languageName(o.language)}{o.dialect && <span className="muted"> · dialect</span>}</td>
                                                <td>{o.category}</td>
                                                <td className="nowrap">{WINDOW[o.window].label}</td>
                                                <td className="nowrap">{LEAD_INTENT[o.intent]}</td>
                                                <td className="nowrap">
                                                    <span className="row wrap" style={{ gap: 4 }}>
                                                        {!o.active && <span className="badge badge-archived">Off</span>}
                                                        {o.highValue && <span className="badge badge-new">High value</span>}
                                                        {o.needsReview && <span className="badge badge-hold">Needs review</span>}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </>
                )}
            {open && (
                <ObjectiveWindow objective={open === "new" ? null : open} markets={profile.markets} canEdit={query.data?.canEdit ?? false}
                    onClose={() => setOpen(null)} />
            )}
        </Panel>
    );
}

function shows(o: Objective, show: Show): boolean {
    if (show === "active") return o.active;
    if (show === "off") return !o.active;
    if (show === "review") return o.needsReview;
    return true;
}
