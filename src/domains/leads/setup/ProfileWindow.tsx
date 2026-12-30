import { useState } from "react";
import { toApiError } from "@/api/errors";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import Field, { FieldError } from "@/shared/components/Forms/Field";
import NumberField from "@/shared/components/Forms/NumberField";
import Modal from "@/shared/components/Overlays/Modal";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { LANGUAGES, useSaveProfile, type Market, type Profile } from "../leadSearchApi";
import { PAGES_SHAPE, isMarketCode, linesOf } from "./setupForm";

type ListKey = "services" | "projectTypes" | "idealClients" | "signals" | "exclusions";

const LISTS: { key: ListKey; label: string; hint: string }[] = [
    { key: "services", label: "Services", hint: "What the company offers." },
    { key: "projectTypes", label: "Kinds of project", hint: "Villas, schools, fit-outs and the like." },
    { key: "idealClients", label: "Clients it looks for", hint: "Kinds of client, never a client's name." },
    { key: "signals", label: "Signs of work", hint: "What on a page shows someone will need the company." },
    { key: "exclusions", label: "Left out", hint: "What a search should pass over." },
];

/**
 * Edits the company profile (lead_search:run), saved whole. It is sent to the search providers, so it never names a
 * client, a contact, money or the company. A market or language an active objective still uses can't be removed: the
 * API says so. `onSaved` is given the profile as saved.
 */
export default function ProfileWindow({ profile, onClose, onSaved }: { profile: Profile; onClose: () => void; onSaved?: (saved: Profile) => void }) {
    const save = useSaveProfile();
    const errors = useFormErrors();
    const [description, setDescription] = useState(profile.description);
    const [lists, setLists] = useState<Record<ListKey, string>>({
        services: profile.services.join("\n"), projectTypes: profile.projectTypes.join("\n"), idealClients: profile.idealClients.join("\n"),
        signals: profile.signals.join("\n"), exclusions: profile.exclusions.join("\n"),
    });
    const [markets, setMarkets] = useState<Market[]>(profile.markets.map((m) => ({ ...m, languages: [...m.languages] })));
    const [pages, setPages] = useState(String(profile.pagesToCheck));
    const fields = save.error ? toApiError(save.error).fieldErrors : {};

    const problems = {
        description: !description.trim() ? "Say what the company does." : null,
        markets: markets.length === 0 ? "Keep at least one market." : null,
        pages: pages === "" || Number(pages) < 1 ? "Say how many pages a search checks." : null,
    };
    const marketProblem = (m: Market) =>
        !isMarketCode(m.code) ? "A market is a two-letter country code, such as LB."
            : !m.name.trim() ? "Name the market."
                : m.languages.length === 0 ? "Choose at least one language for the market."
                    : null;
    const ok = Object.values(problems).every((p) => p == null) && markets.every((m) => marketProblem(m) == null);

    const setMarket = (i: number, change: Partial<Market>) => setMarkets((all) => all.map((m, j) => (j === i ? { ...m, ...change } : m)));
    const toggleLanguage = (i: number, code: string) => setMarket(i, {
        languages: markets[i].languages.includes(code) ? markets[i].languages.filter((l) => l !== code) : [...markets[i].languages, code],
    });

    function submit() {
        if (!ok) return errors.tried();
        save.mutate({
            description: description.trim(),
            services: linesOf(lists.services), projectTypes: linesOf(lists.projectTypes), idealClients: linesOf(lists.idealClients),
            signals: linesOf(lists.signals), exclusions: linesOf(lists.exclusions),
            markets: markets.map((m) => ({ code: m.code.trim().toUpperCase(), name: m.name.trim(), languages: m.languages })),
            pagesToCheck: Number(pages),
        }, { onSuccess: (saved) => { toast({ text: "Profile saved", icon: "checkCircle" }); onSaved?.(saved); onClose(); } });
    }

    return (
        <Modal size="lg" title="Company profile" onClose={onClose}
            sub="Every search is given this. It is sent to the search providers: never name a client, a contact, money or the company."
            foot={
                <>
                    <div className="grow">{save.error && Object.keys(fields).length === 0 ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={save.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={save.isPending} onClick={submit}>Save</button>
                </>
            }>
            <Field id="lsp-description" label="What the company does" required error={errors.show("description", problems.description) ?? fields.description}>
                <AutoGrowTextarea id="lsp-description" className="textarea" minRows={3} maxRows={10} value={description}
                    onBlur={errors.touch("description")} onChange={(e) => setDescription(e.target.value)} />
            </Field>

            <div className="field mt-s">
                <span className="label required">Markets</span>
                {markets.map((m, i) => (
                    <div key={i} className="mt-s">
                        <div className="row wrap" style={{ gap: 8 }}>
                            <input className="input" style={{ width: 70 }} aria-label={`Market ${i + 1} code`} value={m.code} maxLength={2} placeholder="LB"
                                onBlur={errors.touch(`market-${i}`)} onChange={(e) => setMarket(i, { code: e.target.value.toUpperCase() })} />
                            <input className="input" style={{ width: 200 }} aria-label={`Market ${i + 1} name`} value={m.name} placeholder="Lebanon"
                                onBlur={errors.touch(`market-${i}`)} onChange={(e) => setMarket(i, { name: e.target.value })} />
                            {Object.entries(LANGUAGES).map(([code, name]) => (
                                <label key={code} className="scope-check" style={{ alignItems: "center" }}>
                                    <input type="checkbox" checked={m.languages.includes(code)} onChange={() => toggleLanguage(i, code)} aria-label={`Market ${i + 1} in ${name}`} />
                                    <span>{name}</span>
                                </label>
                            ))}
                            <button type="button" className="icon-btn" aria-label={`Remove market ${i + 1}`} title="Remove"
                                onClick={() => setMarkets((all) => all.filter((_, j) => j !== i))}><Icon name="trash" /></button>
                        </div>
                        <FieldError message={errors.show(`market-${i}`, marketProblem(m)) ?? fields[`markets[${i}].code`] ?? fields[`markets[${i}].name`] ?? fields[`markets[${i}].languages`]} />
                    </div>
                ))}
                <FieldError message={errors.show("markets", problems.markets) ?? fields.markets} />
                <button type="button" className="btn btn-sm mt-s" onClick={() => setMarkets((all) => [...all, { code: "", name: "", languages: [] }])}>
                    <Icon name="plus" />Add a market
                </button>
            </div>

            <div className="grid g-2 mt-s">
                {LISTS.map((l) => (
                    <Field key={l.key} id={`lsp-${l.key}`} label={l.label} error={fields[l.key]} hint={`${l.hint} One per line.`}>
                        <AutoGrowTextarea id={`lsp-${l.key}`} className="textarea" minRows={3} maxRows={8} value={lists[l.key]}
                            onChange={(e) => setLists((all) => ({ ...all, [l.key]: e.target.value }))} />
                    </Field>
                ))}
                <Field id="lsp-pages" label="Pages a search checks" required error={errors.show("pages", problems.pages) ?? fields.pagesToCheck}
                    hint="The best pages a search reads and checks. Each one costs, so fewer pages cost less.">
                    <NumberField id="lsp-pages" className="input" shape={PAGES_SHAPE} value={pages} onChange={setPages} />
                </Field>
            </div>
        </Modal>
    );
}
