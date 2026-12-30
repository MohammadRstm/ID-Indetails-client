import { useState } from "react";
import { toApiError } from "@/api/errors";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import Field from "@/shared/components/Forms/Field";
import { Segmented, SwitchRow, Toggle } from "@/shared/components/Forms/Filters";
import Select from "@/shared/components/Forms/Select";
import Modal from "@/shared/components/Overlays/Modal";
import { fmtDateY } from "@/shared/format/time";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import {
    LEAD_INTENT, languageName, useDiscardDraft, useSaveObjective,
    type LeadIntent, type Market, type Objective, type ObjectiveWindow as Window,
} from "../leadSearchApi";
import { WINDOW, linesOf } from "./setupForm";

type Props = {
    /** The objective to show or change; null adds one. */
    objective: Objective | null;
    /** The profile's markets: an objective's market and language come from them. */
    markets: Market[];
    canEdit: boolean;
    onClose: () => void;
};

/**
 * One objective: what it looks for and the queries it runs. With lead_search:run it is changed here, switched off
 * (never deleted) or marked high value, which has Claude search the web for it too and costs more. A draft by Claude
 * is read here, then switched on, which makes it an ordinary objective, or discarded, which deletes it.
 */
export default function ObjectiveWindow({ objective, markets, canEdit, onClose }: Props) {
    if (!canEdit && objective) return <ObjectiveView objective={objective} onClose={onClose} />;
    return <ObjectiveForm objective={objective} markets={markets} onClose={onClose} />;
}

function ObjectiveView({ objective: o, onClose }: { objective: Objective; onClose: () => void }) {
    return (
        <Modal size="md" title={`Objective ${o.code}`} sub={o.category} onClose={onClose} foot={<button type="button" className="btn" onClick={onClose}>Close</button>}>
            <dl className="stack" style={{ gap: 8 }}>
                <div><dt className="muted">Where</dt><dd>{o.market}{o.city ? `, ${o.city}` : ""} · {languageName(o.language)}{o.dialect ? ", in Lebanese dialect" : ""}</dd></div>
                <div><dt className="muted">Looks for</dt><dd>{WINDOW[o.window].label}, {LEAD_INTENT[o.intent].toLowerCase()}</dd></div>
                <div><dt className="muted">Brief</dt><dd style={{ whiteSpace: "pre-wrap" }}>{o.brief}</dd></div>
                <div><dt className="muted">Queries</dt><dd>{o.queries.map((q, i) => <div key={i} dir="auto">{q}</div>)}</dd></div>
                <div><dt className="muted">State</dt><dd>{[o.draftedAt ? `A draft by Claude, ${fmtDateY(o.draftedAt)}` : o.active ? "Active" : "Switched off", o.highValue && "high value", o.needsReview && "needs review"].filter(Boolean).join(", ")}</dd></div>
            </dl>
        </Modal>
    );
}

function ObjectiveForm({ objective: o, markets, onClose }: { objective: Objective | null; markets: Market[]; onClose: () => void }) {
    const save = useSaveObjective(o?.id ?? null);
    const discard = useDiscardDraft();
    const [discarding, setDiscarding] = useState(false);
    const errors = useFormErrors();
    const [code, setCode] = useState(o?.code ?? "");
    const [market, setMarket] = useState(o?.market ?? markets[0]?.code ?? "");
    const [language, setLanguage] = useState(o?.language ?? markets[0]?.languages[0] ?? "");
    const [dialect, setDialect] = useState(o?.dialect ?? false);
    const [city, setCity] = useState(o?.city ?? "");
    const [category, setCategory] = useState(o?.category ?? "");
    const [window, setWindow] = useState<Window>(o?.window ?? "signal");
    const [intent, setIntent] = useState<LeadIntent>(o?.intent ?? "explicit");
    const [brief, setBrief] = useState(o?.brief ?? "");
    const [queries, setQueries] = useState(o?.queries.join("\n") ?? "");
    const [active, setActive] = useState(o?.active ?? true);
    const [highValue, setHighValue] = useState(o?.highValue ?? false);
    const [needsReview, setNeedsReview] = useState(o?.needsReview ?? false);
    const fields = save.error ? toApiError(save.error).fieldErrors : {};

    // a market the profile no longer has still shows, so the objective can be moved off it
    const marketOptions = [...markets.map((m) => ({ value: m.code, label: `${m.name} (${m.code})` })),
        ...(market && !markets.some((m) => m.code === market) ? [{ value: market, label: market }] : [])];
    const languages = markets.find((m) => m.code === market)?.languages ?? [];
    const languageOptions = [...languages.map((l) => ({ value: l, label: languageName(l) })),
        ...(language && !languages.includes(language) ? [{ value: language, label: languageName(language) }] : [])];

    const problems = {
        code: !code.trim() ? "Give the objective a code, such as EN-02." : null,
        market: !market ? "Choose a market." : null,
        language: !language ? "Choose a language." : null,
        category: !category.trim() ? "Give the objective a category." : null,
        brief: !brief.trim() ? "Say what the objective looks for." : null,
        queries: linesOf(queries).length === 0 ? "Give at least one query." : null,
    };
    const ok = Object.values(problems).every((p) => p == null);
    const shown = (key: keyof typeof problems) => errors.show(key, problems[key]) ?? fields[key];

    function chooseMarket(next: string) {
        setMarket(next);
        const nextLanguages = markets.find((m) => m.code === next)?.languages ?? [];
        if (!nextLanguages.includes(language)) setLanguage(nextLanguages[0] ?? "");
    }

    function submit() {
        if (!ok) return errors.tried();
        save.mutate({
            code: code.trim().toUpperCase(), market, language, dialect, city: city.trim() || null, category: category.trim(), window, intent,
            brief: brief.trim(), queries: linesOf(queries), active, highValue, needsReview,
        }, { onSuccess: () => { toast({ text: o ? "Objective saved" : "Objective added", icon: "checkCircle" }); onClose(); } });
    }

    return (
        <Modal size="lg" title={o ? `Objective ${o.code}` : "Add an objective"} onClose={onClose}
            sub="Its brief and queries are sent to the search providers: never name a client, a contact, money or the company."
            foot={
                discarding && o ? (
                    <div className="row grow" role="group" aria-label="Discard this draft?" style={{ justifyContent: "flex-end" }}>
                        <span className="grow">{discard.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={discard.error} /></span> : "Discard this draft? It is deleted."}</span>
                        <button type="button" className="btn" onClick={() => setDiscarding(false)}>Keep it</button>
                        <button type="button" className="btn btn-primary" disabled={discard.isPending}
                            onClick={() => discard.mutate(o.id, { onSuccess: () => { toast({ text: "Draft discarded", icon: "checkCircle" }); onClose(); } })}>Discard</button>
                    </div>
                ) : (
                    <>
                        <div className="grow">
                            {save.error && Object.keys(fields).length === 0 ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={save.error} /></span>
                                : o?.draftedAt && <button type="button" className="btn btn-quiet" onClick={() => { discard.reset(); setDiscarding(true); }}><Icon name="trash" />Discard draft</button>}
                        </div>
                        <button type="button" className="btn" onClick={onClose}>Cancel</button>
                        <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={submit}>{o ? "Save" : "Add"}</button>
                    </>
                )
            }>
            {o?.draftedAt && (
                <div className="banner hold" role="note" style={{ marginBottom: 12 }}>
                    <Icon name="info" />
                    <div><b>A draft by Claude</b>, {fmtDateY(o.draftedAt)}. Read it and change what needs it, then switch it on so searches run it, or discard it.</div>
                </div>
            )}
            <div className="grid g-2">
                <Field id="lso-code" label="Code" required error={shown("code")}>
                    <input id="lso-code" className="input" value={code} placeholder="EN-02" onBlur={errors.touch("code")} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                </Field>
                <Field id="lso-category" label="Category" required error={shown("category")}>
                    <input id="lso-category" className="input" value={category} placeholder="Schools and universities" onBlur={errors.touch("category")} onChange={(e) => setCategory(e.target.value)} />
                </Field>
                <Field id="lso-market" label="Market" required error={shown("market")}>
                    <Select id="lso-market" aria-label="Market" value={market} options={marketOptions} onChange={chooseMarket} />
                </Field>
                <Field id="lso-language" label="Language" required error={shown("language")}>
                    <Select id="lso-language" aria-label="Language" value={language} options={languageOptions} onChange={setLanguage} />
                </Field>
                <Field id="lso-city" label="City" error={fields.city}>
                    <input id="lso-city" className="input" value={city} placeholder="Optional" onChange={(e) => setCity(e.target.value)} />
                </Field>
                <Field id="lso-intent" label="The intent it looks for" error={fields.intent}>
                    <Select id="lso-intent" aria-label="Intent" value={intent} onChange={setIntent}
                        options={(Object.keys(LEAD_INTENT) as LeadIntent[]).map((i) => ({ value: i, label: LEAD_INTENT[i] }))} />
                </Field>
            </div>
            <Field id="lso-window" label="Looks for" hint={WINDOW[window].hint} error={fields.window}>
                <Segmented value={window} onChange={setWindow} aria-label="Looks for"
                    options={(Object.keys(WINDOW) as Window[]).map((w) => ({ value: w, label: WINDOW[w].label }))} />
            </Field>
            <Field id="lso-brief" label="Brief" required error={shown("brief")} hint="What the objective looks for. It picks the passages a search returns.">
                <AutoGrowTextarea id="lso-brief" className="textarea" minRows={3} maxRows={8} value={brief} dir="auto"
                    onBlur={errors.touch("brief")} onChange={(e) => setBrief(e.target.value)} />
            </Field>
            <Field id="lso-queries" label="Queries" required error={shown("queries") ?? Object.entries(fields).find(([k]) => k.startsWith("queries["))?.[1]}
                hint="What is searched for, one per line, in the objective's language.">
                <AutoGrowTextarea id="lso-queries" className="textarea" minRows={3} maxRows={8} value={queries} dir="auto"
                    onBlur={errors.touch("queries")} onChange={(e) => setQueries(e.target.value)} />
            </Field>
            <SwitchRow title="Active" description={o?.draftedAt ? "Searches run it. Switched on, the draft becomes an ordinary objective, switched off from then on, never deleted." : "Searches run it. An objective is switched off, never deleted."}
                control={<Toggle checked={active} onChange={setActive} label="Active" />} />
            <SwitchRow title="High value" description="Claude also searches the web for it itself, which costs more."
                control={<Toggle checked={highValue} onChange={setHighValue} label="High value" />} />
            <SwitchRow title="Lebanese dialect" description="Its queries are in Lebanese dialect rather than standard Arabic."
                control={<Toggle checked={dialect} onChange={setDialect} label="Lebanese dialect" />} />
            <SwitchRow title="Needs review" description="Its wording waits for a native speaker to read it."
                control={<Toggle checked={needsReview} onChange={setNeedsReview} label="Needs review" />} />
        </Modal>
    );
}
