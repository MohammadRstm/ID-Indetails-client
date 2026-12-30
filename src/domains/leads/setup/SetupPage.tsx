import { useState } from "react";
import { useSearchParams } from "react-router";
import { loadFailed } from "@/api/queryState";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import Panel, { PageHead } from "@/shared/components/Data/Panel";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { ChipGroup } from "@/shared/components/Forms/Filters";
import { fmtDateY } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import type { IconName } from "@/shared/icons/icons";
import { clickable } from "@/shared/utils/clickable";
import { rowProps } from "@/shared/utils/protonSpot";
import {
    LEAD_INTENT, languageName, pairName, useCancelSearch, useLeadSearchProfile, useObjectives, useRunningDraft,
    type Objective, type Profile, type Search,
} from "../leadSearchApi";
import DraftWindow, { type DraftAsk } from "./DraftWindow";
import ObjectiveWindow from "./ObjectiveWindow";
import ProfileWindow from "./ProfileWindow";
import { WINDOW } from "./setupForm";

type Show = "active" | "off" | "review" | "drafts" | "all";

/** A market in a language the profile just gained, with its name. */
type Added = { market: string; language: string; name: string };

const pairsOf = (p: Profile): Added[] => p.markets.flatMap((m) => m.languages.map((l) => ({ market: m.code, language: l, name: pairName(m.name, l) })));

/**
 * Lead Search's Setup page (lead_search:view): the company profile and the objectives, the only things a search is
 * given. With lead_search:run (the API's canEdit) the profile is edited, and objectives added, changed, switched off or
 * marked high value, or drafted by Claude: drafts wait switched off until someone switches them on or discards them.
 * Nothing is drafted on its own: after the profile gains a market or a language, the page only offers to. The Arabic
 * objectives carry a "needs review" mark until a native speaker has read them.
 */
export default function SetupPage() {
    const profile = useLeadSearchProfile();
    const [added, setAdded] = useState<Added[]>([]);
    return (
        <div className="page">
            <PageHead title="Setup" sub="What every search is given: the company profile and the objectives. Both are sent to the search providers." />
            {loadFailed(profile) ? <LoadError error={profile.error} retry={() => profile.refetch()} what="the profile" />
                : !profile.data ? <SkeletonLines lines={8} />
                    : (
                        <>
                            <ProfilePanel profile={profile.data} onAdded={setAdded} />
                            <ObjectivesPanel profile={profile.data} added={added} onDismissAdded={() => setAdded([])} />
                        </>
                    )}
        </div>
    );
}

/**
 * The profile read top to bottom: what the company does, then where it works and what it offers, then who a search looks
 * for and what it passes over. Every list item stands on its own line or tag, never run together in a sentence.
 */
function ProfilePanel({ profile, onAdded }: { profile: Profile; onAdded: (added: Added[]) => void }) {
    const [editing, setEditing] = useState(false);
    // a link (?profile=edit, as Proton opens it) opens the form for those who may edit the profile
    const [params, setParams] = useSearchParams();
    const linkedEdit = params.get("profile") === "edit" && profile.canEdit;
    const stopEditing = () => {
        setEditing(false);
        if (params.has("profile")) {
            params.delete("profile");
            setParams(params, { replace: true });
        }
    };
    function saved(next: Profile) {
        const before = new Set(pairsOf(profile).map((p) => `${p.market}:${p.language}`));
        const gained = pairsOf(next).filter((p) => !before.has(`${p.market}:${p.language}`));
        if (gained.length > 0) onAdded(gained);
    }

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
            {(editing || linkedEdit) && <ProfileWindow profile={profile} onClose={stopEditing} onSaved={saved} />}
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

function ObjectivesPanel({ profile, added, onDismissAdded }: { profile: Profile; added: Added[]; onDismissAdded: () => void }) {
    const query = useObjectives();
    const running = useRunningDraft();
    const [show, setShow] = useState<Show>("active");
    const [picked, setPicked] = useState<Objective | "new" | null>(null);
    const [drafting, setDrafting] = useState<DraftAsk | null>(null);
    // a link opens an objective (?objective=<id>, read-only without the right to edit) or the new one's form (?objective=new)
    const [params, setParams] = useSearchParams();
    const asked = params.get("objective");
    const linked = asked === "new" ? (query.data?.canEdit ? "new" as const : null) : query.data?.items.find((o) => String(o.id) === asked) ?? null;
    const open = picked ?? linked;
    const setOpen = (next: Objective | "new" | null) => {
        setPicked(next);
        if (next == null && params.has("objective")) {
            params.delete("objective");
            setParams(params, { replace: true });
        }
    };
    const items = query.data?.items ?? [];
    const pairs = query.data?.pairs ?? [];
    const canEdit = query.data?.canEdit ?? false;
    const gaps = pairs.filter((p) => p.gap).sort((a, b) => a.active - b.active);
    const count = (s: Show) => items.filter((o) => shows(o, s)).length;
    const listed = items.filter((o) => shows(o, show));

    return (
        <Panel className="mt" title="Objectives" spot="setup_objectives" sub="What a search looks for: one kind of opportunity in one market and language, with its queries."
            tools={canEdit && (
                <span className="row wrap" style={{ gap: 6 }}>
                    <button type="button" className="btn btn-sm" disabled={running != null} onClick={() => setDrafting("gaps")}><Icon name="target" />Suggest objectives</button>
                    <button type="button" className="btn btn-sm" onClick={() => setOpen("new")}><Icon name="plus" />Add an objective</button>
                </span>
            )}>
            {loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the objectives" />
                : !query.data ? <SkeletonLines lines={6} /> : (
                    <>
                        {running ? <Drafting run={running} profile={profile} canEdit={canEdit} />
                            : canEdit && added.length > 0 && (
                                <div className="banner hold" role="status" aria-label="New in the profile">
                                    <Icon name="info" />
                                    <div className="grow">
                                        <b>The profile now has {added.map((a) => a.name).join(" and ")}.</b> Claude can draft objectives for {added.length === 1 ? "it" : "them"}; nothing is drafted until you ask.
                                    </div>
                                    <button type="button" className="btn btn-sm" onClick={() => { setDrafting(added.length === 1 ? added[0] : "gaps"); onDismissAdded(); }}>
                                        Draft for {added.length === 1 ? "it" : "them"}
                                    </button>
                                    <button type="button" className="btn btn-sm btn-quiet" onClick={onDismissAdded}>Not now</button>
                                </div>
                            )}
                        {gaps.length > 0 && (
                            <p className="hint mt-s" aria-label="Thin markets and languages">
                                <b>Thin:</b> {gaps.map((g) => `${pairName(g.marketName, g.language)} (${g.active === 0 ? "none" : g.active} active)`).join(" · ")}.
                                {canEdit && !running && <> <button type="button" className="link" onClick={() => setDrafting("gaps")}>Draft for them</button></>}
                            </p>
                        )}
                        <div className="filters">
                            <ChipGroup value={show} onChange={setShow} aria-label="Objectives shown" options={[
                                { value: "active", label: "Active", count: count("active") },
                                { value: "review", label: "Needs review", count: count("review") },
                                { value: "drafts", label: "Drafts", count: count("drafts") },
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
                                            <tr key={o.id} className="click" {...clickable(() => setOpen(o))} {...rowProps("lead_search_objective", o.id)}>
                                                <td className="nowrap"><b>{o.code}</b></td>
                                                <td className="nowrap">{o.market}{o.city && <span className="muted"> · {o.city}</span>}</td>
                                                <td className="nowrap">{languageName(o.language)}{o.dialect && <span className="muted"> · dialect</span>}</td>
                                                <td>{o.category}</td>
                                                <td className="nowrap">{WINDOW[o.window].label}</td>
                                                <td className="nowrap">{LEAD_INTENT[o.intent]}</td>
                                                <td className="nowrap">
                                                    <span className="row wrap" style={{ gap: 4 }}>
                                                        {o.draftedAt ? <span className="badge badge-new">Draft</span> : !o.active && <span className="badge badge-archived">Off</span>}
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
                <ObjectiveWindow objective={open === "new" ? null : open} markets={profile.markets} canEdit={canEdit}
                    onClose={() => setOpen(null)} />
            )}
            {drafting && <DraftWindow ask={drafting} pairs={pairs} onClose={() => setDrafting(null)} />}
        </Panel>
    );
}

/** Claude drafting objectives now: for what, and cancelling it. The objectives are read again when it ends. */
function Drafting({ run, profile, canEdit }: { run: Search; profile: Profile; canEdit: boolean }) {
    const cancel = useCancelSearch();
    const market = profile.markets.find((m) => m.code === run.market);
    const what = run.market && run.language ? `for ${pairName(market?.name ?? run.market, run.language)}` : "where the objectives are thin";
    return (
        <div className="banner hold" role="status" aria-label="Drafting objectives">
            <Icon name="refresh" />
            <div className="grow">
                <b>Claude is drafting objectives {what}.</b> The drafts are added here, switched off, when it ends. Whoever asked is told then.
                {run.cancelRequested && <span className="muted"> Cancelling.</span>}
                {cancel.error && <div className="err" role="alert"><Icon name="alert" /><ErrorMessage error={cancel.error} /></div>}
            </div>
            {canEdit && !run.cancelRequested && (
                <button type="button" className="btn btn-sm" disabled={cancel.isPending} onClick={() => cancel.mutate(run.id)}>Cancel it</button>
            )}
        </div>
    );
}

function shows(o: Objective, show: Show): boolean {
    if (show === "active") return o.active;
    if (show === "off") return !o.active;
    if (show === "review") return o.needsReview;
    if (show === "drafts") return o.draftedAt != null;
    return true;
}
