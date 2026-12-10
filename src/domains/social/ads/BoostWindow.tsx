import { useState } from "react";
import { Link } from "react-router";
import { toApiError } from "@/api/errors";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import AmountField from "@/shared/components/Forms/AmountField";
import { FieldError } from "@/shared/components/Forms/Field";
import { Segmented } from "@/shared/components/Forms/Filters";
import Select from "@/shared/components/Forms/Select";
import Modal from "@/shared/components/Overlays/Modal";
import useDebounce from "@/shared/hooks/useDebounce";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { PlatformName, Where } from "../PlatformLogo";
import type { SocialPost } from "../posts/postsApi";
import {
    AD_STATUS, fmtAdMoney, HOUSING_MIN_RADIUS_KM, MAX_AGE, MAX_RADIUS_KM, MIN_AGE, MIN_RADIUS_KM, spendsUpTo,
    useAdAction, useBoost, useLeadForms, useTargeting,
    type AdCaps, type AdChat, type AdDetail, type AdGoal, type AdInterest, type AdPlace,
} from "./adsApi";

/** A place of a post that went out: the account's name is shown when it is known. */
type Target = Pick<SocialPost["targets"][number], "id" | "platform" | "placement"> & { accountName?: string };

type Props = {
    /** The post's places that went out and can be boosted (at least one). */
    targets: Target[];
    caps: AdCaps;
    /** Where to show it to start with, such as the countries a suggestion found the company's clients in. */
    initialPlaces?: AdPlace[];
    onClose: () => void;
};

const AGES = Array.from({ length: MAX_AGE - MIN_AGE + 1 }, (_, i) => String(MIN_AGE + i));
const ageLabel = (age: string) => (Number(age) === MAX_AGE ? `${MAX_AGE}+` : age);

/**
 * Boosts a published post (social_ads:manage): where, the goal, a daily or total budget for some days, and who sees it.
 * The API checks every rule (the caps, Meta's housing limits) and answers in its own words; a Meta step that refused
 * leaves the boost failed with Meta's reason, to try again from here.
 */
export default function BoostWindow({ targets, caps, initialPlaces, onClose }: Props) {
    const boost = useBoost();
    const [result, setResult] = useState<AdDetail | null>(null);
    const [targetId, setTargetId] = useState(targets[0].id);
    const target = targets.find((t) => t.id === targetId) ?? targets[0];
    const [goal, setGoal] = useState<AdGoal>("seen");
    const [perDay, setPerDay] = useState(true);
    const [budget, setBudget] = useState<number | null>(null);
    const [days, setDays] = useState("7");
    const [places, setPlaces] = useState<AdPlace[]>(initialPlaces ?? []);
    const [ageMin, setAgeMin] = useState(MIN_AGE);
    const [ageMax, setAgeMax] = useState(MAX_AGE);
    const [interests, setInterests] = useState<AdInterest[]>([]);
    const [facebook, setFacebook] = useState(target.platform === "facebook");
    const [instagram, setInstagram] = useState(target.platform === "instagram");
    const [chat, setChat] = useState<AdChat>(target.platform === "instagram" ? "instagram_direct" : "messenger");
    const [leadFormId, setLeadFormId] = useState("");
    const [housing, setHousing] = useState(false);
    const forms = useLeadForms(goal === "leads");
    const errors = useFormErrors();

    const dayCount = Number(days);
    const minRadius = housing ? HOUSING_MIN_RADIUS_KM : MIN_RADIUS_KM;
    const problems = {
        budget: !(budget && budget > 0) ? "Enter the budget."
            : perDay && budget < caps.minDailyBudget ? `A daily budget is at least ${fmtAdMoney(caps.minDailyBudget, caps.currency)}.` : null,
        days: !(Number.isInteger(dayCount) && dayCount >= 1 && dayCount <= caps.maxDays) ? `A boost runs from 1 to ${caps.maxDays} days.` : null,
        places: places.length === 0 ? "Choose at least one country or city." : null,
        leadFormId: goal === "leads" && !leadFormId ? "Choose the instant form people fill in." : null,
    };
    const ok = Object.values(problems).every((p) => p == null);
    const fields = boost.error ? toApiError(boost.error).fieldErrors : {};
    const audienceError = Object.entries(fields).find(([k]) => k.startsWith("audience"))?.[1];
    const fieldShown = (key: keyof typeof problems, apiKey: string = key) => errors.show(key, problems[key]) ?? fields[apiKey];

    function chooseTarget(id: string) {
        const next = targets.find((t) => String(t.id) === id)!;
        setTargetId(next.id);
        // the post's own platform always shows it; Leads come only from the Facebook post
        if (next.platform === "facebook") setFacebook(true); else setInstagram(true);
        if (next.platform !== "facebook" && goal === "leads") setGoal("seen");
    }

    function chooseHousing(on: boolean) {
        setHousing(on);
        if (!on) return;
        // Meta's rule for housing: every age, no interests, cities of at least 15 km
        setAgeMin(MIN_AGE);
        setAgeMax(MAX_AGE);
        setInterests([]);
        setPlaces((ps) => ps.map((p) => (p.kind === "city" && (p.radiusKm ?? 0) < HOUSING_MIN_RADIUS_KM ? { ...p, radiusKm: HOUSING_MIN_RADIUS_KM } : p)));
    }

    async function submit() {
        if (boost.isPending) return;
        if (!ok) return errors.tried();
        try {
            const saved = await boost.mutateAsync({
                targetId: target.id,
                goal,
                dailyBudget: perDay ? budget : null,
                totalBudget: perDay ? null : budget,
                days: dayCount,
                audience: { places, ageMin, ageMax, interests, facebook, instagram },
                housing,
                chat: goal === "messages" ? chat : null,
                leadFormId: goal === "leads" ? leadFormId : null,
                name: null,
            });
            setResult(saved);
        } catch {
            // the answer is shown in the window
        }
    }

    if (result) return <BoostResult result={result} onClose={onClose} />;

    const general = boost.error && Object.keys(fields).length === 0;
    return (
        <Modal size="md" title="Boost this post" sub="Meta reviews the ad before it runs, and charges the card on the company's ad account." onClose={onClose}
            foot={
                <>
                    <div className="grow">
                        {general ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={boost.error} /></span>
                            : budget && budget > 0 && dayCount > 0 ? <span>Spends up to <b>{fmtAdMoney(spendsUpTo(budget, perDay, dayCount), caps.currency)}</b></span> : null}
                    </div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={boost.isPending} onClick={() => void submit()}>{boost.isPending ? "Boosting…" : "Boost"}</button>
                </>
            }>
            <div className="post-form">
                {targets.length > 1 && (
                    <div className="field">
                        <span className="label">Which place</span>
                        <Segmented value={String(target.id)} onChange={chooseTarget} aria-label="Which place"
                            options={targets.map((t) => ({ value: String(t.id), label: <Where platform={t.platform} placement={t.placement} /> }))} />
                    </div>
                )}
                {targets.length === 1 && <div><Where platform={target.platform} placement={target.placement} />{target.accountName && <> on {target.accountName}</>}</div>}

                <div className="field">
                    <span className="label">Goal</span>
                    <Segmented value={goal} onChange={setGoal} aria-label="Goal"
                        options={[
                            { value: "seen" as const, label: "Seen" },
                            { value: "messages" as const, label: "Messages" },
                            ...(target.platform === "facebook" ? [{ value: "leads" as const, label: "Leads" }] : []),
                        ]} />
                    <div className="hint">
                        {goal === "seen" ? "Shown to as many people as the budget reaches."
                            : goal === "messages" ? "People start a chat with the company."
                                : "People fill in one of the Page's instant forms. Leads come from the Facebook post only."}
                    </div>
                    <FieldError message={fields.goal} />
                </div>

                {goal === "messages" && (
                    <div className="field">
                        <span className="label">Where people write</span>
                        <Segmented value={chat} onChange={setChat} aria-label="Where people write"
                            options={[{ value: "messenger" as const, label: "Messenger" }, { value: "instagram_direct" as const, label: "Instagram Direct" }]} />
                        <FieldError message={fields.chat} />
                    </div>
                )}
                {goal === "leads" && (
                    <div className="field">
                        <label className="label required" htmlFor="boost-form">Instant form</label>
                        {forms.isError ? <ErrorMessage error={forms.error} />
                            : (
                                <Select id="boost-form" value={leadFormId} onChange={setLeadFormId} aria-label="Instant form"
                                    options={(forms.data ?? []).filter((f) => f.active).map((f) => ({ value: f.id, label: f.name }))} />
                            )}
                        <FieldError message={fieldShown("leadFormId")} />
                    </div>
                )}

                <div className="grid g-2">
                    <div className="field">
                        <span className="label required">Budget</span>
                        <Segmented value={perDay ? "day" : "all"} onChange={(v) => setPerDay(v === "day")} aria-label="Budget"
                            options={[{ value: "day", label: "A day" }, { value: "all", label: "In all" }]} />
                        <div className="mt-s">
                            <AmountField value={budget} onChange={(v) => setBudget(v || null)} currency={caps.currency ?? "USD"} currencies={false}
                                aria-label={perDay ? "Daily budget" : "Total budget"} onBlur={errors.touch("budget")} />
                        </div>
                        <FieldError message={fieldShown("budget", perDay ? "dailyBudget" : "totalBudget")} />
                    </div>
                    <div className="field">
                        <label className="label required" htmlFor="boost-days">Days</label>
                        <input id="boost-days" className="input" inputMode="numeric" value={days} onBlur={errors.touch("days")}
                            onChange={(e) => setDays(e.target.value.replace(/\D/g, "").slice(0, 3))} />
                        <FieldError message={fieldShown("days")} />
                        <div className="hint">From now, up to {caps.maxDays} days.</div>
                    </div>
                </div>

                <div className="field">
                    <span className="label required">Places</span>
                    <TargetSearch kind="place" label="Search countries and cities"
                        onPick={(o) => !places.some((p) => p.key === o.key) && setPlaces([...places, {
                            key: o.key, name: o.name, kind: o.placeKind ?? "country",
                            radiusKm: o.placeKind === "city" ? Math.max(25, minRadius) : null,
                        }])} />
                    {places.length > 0 && (
                        <ul className="stack mt-s" style={{ gap: 6 }} aria-label="Places">
                            {places.map((p) => (
                                <li key={p.key} className="row wrap" style={{ gap: 8 }}>
                                    <span className="grow">{p.name} <span className="muted">{p.kind === "city" ? "city" : "country"}</span></span>
                                    {p.kind === "city" && (
                                        <label className="row" style={{ gap: 6 }}>
                                            <input type="range" min={minRadius} max={MAX_RADIUS_KM} value={p.radiusKm ?? minRadius} aria-label={`Radius around ${p.name}`}
                                                onChange={(e) => setPlaces(places.map((x) => (x.key === p.key ? { ...x, radiusKm: Number(e.target.value) } : x)))} />
                                            <span className="mono">{p.radiusKm} km</span>
                                        </label>
                                    )}
                                    <button type="button" className="icon-btn" aria-label={`Remove ${p.name}`} onClick={() => setPlaces(places.filter((x) => x.key !== p.key))}><Icon name="x" /></button>
                                </li>
                            ))}
                        </ul>
                    )}
                    <FieldError message={errors.show("places", problems.places) ?? audienceError} />
                </div>

                <div className="grid g-2">
                    <div className="field">
                        <label className="label" htmlFor="boost-age-min">From age</label>
                        <Select id="boost-age-min" value={String(ageMin)} disabled={housing} aria-label="From age"
                            options={AGES.filter((a) => Number(a) <= ageMax).map((a) => ({ value: a, label: ageLabel(a) }))} onChange={(a) => setAgeMin(Number(a))} />
                    </div>
                    <div className="field">
                        <label className="label" htmlFor="boost-age-max">To age</label>
                        <Select id="boost-age-max" value={String(ageMax)} disabled={housing} aria-label="To age"
                            options={AGES.filter((a) => Number(a) >= ageMin).map((a) => ({ value: a, label: ageLabel(a) }))} onChange={(a) => setAgeMax(Number(a))} />
                    </div>
                </div>

                {!housing && (
                    <div className="field">
                        <span className="label">Interests</span>
                        <TargetSearch kind="interest" label="Search interests (optional)"
                            onPick={(o) => !interests.some((i) => i.id === o.key) && setInterests([...interests, { id: o.key, name: o.name }])} />
                        {interests.length > 0 && (
                            <div className="chips mt-s" aria-label="Interests">
                                {interests.map((i) => (
                                    <button key={i.id} type="button" className="chip on" aria-label={`Remove ${i.name}`} onClick={() => setInterests(interests.filter((x) => x.id !== i.id))}>
                                        {i.name} <Icon name="x" />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                    <legend className="label">Shown on</legend>
                    <div className="row wrap" style={{ gap: 16 }}>
                        <label className="post-tick">
                            <input type="checkbox" checked={facebook} disabled={target.platform === "facebook"} onChange={(e) => setFacebook(e.target.checked)} />
                            <PlatformName platform="facebook" />
                        </label>
                        <label className="post-tick">
                            <input type="checkbox" checked={instagram} disabled={target.platform === "instagram"} onChange={(e) => setInstagram(e.target.checked)} />
                            <PlatformName platform="instagram" />
                        </label>
                    </div>
                    <div className="hint">Always on the post's own platform.</div>
                </fieldset>

                <div className="field">
                    <label className="post-tick">
                        <input type="checkbox" checked={housing} onChange={(e) => chooseHousing(e.target.checked)} />
                        <span>It's about selling or renting homes (housing)</span>
                    </label>
                    <div className="hint">Meta's rule for housing ads: they show to every age from {MIN_AGE} to {MAX_AGE}+, can't target interests, and cities need a radius of at least {HOUSING_MIN_RADIUS_KM} km.</div>
                    <FieldError message={fields.housing} />
                </div>
            </div>
        </Modal>
    );
}

/** A search box over Meta's places or interests: what was typed, after a moment, and a button for each match. */
function TargetSearch({ kind, label, onPick }: { kind: "place" | "interest"; label: string; onPick: (option: { key: string; name: string; placeKind: AdPlace["kind"] | null }) => void }) {
    const [typed, setTyped] = useState("");
    const q = useDebounce({ value: typed, debounceTimeMs: 300 });
    const found = useTargeting(kind, q);
    return (
        <div>
            <div className="search">
                <Icon name="search" />
                <input className="input" value={typed} placeholder={label} aria-label={label} onChange={(e) => setTyped(e.target.value)} />
            </div>
            {found.isError && <ErrorMessage error={found.error} />}
            {found.data && q.trim().length >= 2 && (
                found.data.length === 0 ? <p className="muted mt-s">Nothing matches.</p> : (
                    <div className="chips mt-s" aria-label={kind === "place" ? "Matching places" : "Matching interests"}>
                        {found.data.map((o) => (
                            <button key={o.key} type="button" className="chip" onClick={() => { onPick(o); setTyped(""); }}>
                                <Icon name="plus" />{o.name}{o.placeKind === "city" && o.countryCode ? `, ${o.countryCode}` : ""}
                            </button>
                        ))}
                    </div>
                )
            )}
        </div>
    );
}

/** What came of a boost: in review at Meta, or failed with Meta's reason and a way to try again. */
function BoostResult({ result, onClose }: { result: AdDetail; onClose: () => void }) {
    const retry = useAdAction(result.campaign.id);
    const c = retry.data?.campaign ?? result.campaign;
    const status = AD_STATUS[c.status];
    const failed = c.status === "failed";
    return (
        <Modal title={failed ? "The boost didn't go through" : "Boost sent"} onClose={onClose}
            foot={
                <>
                    <div className="grow">{retry.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={retry.error} /></span> : null}</div>
                    <Link className="btn" to={`/social/ads/${c.id}`}>Open the ad</Link>
                    {failed && c.canRetry && <button type="button" className="btn btn-primary" disabled={retry.isPending} onClick={() => retry.mutate("retry")}><Icon name="refresh" />Try again</button>}
                    {!failed && <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>}
                </>
            }>
            <p><span className={status.badge}><Icon name={status.icon} />{status.label}</span> {c.name}</p>
            {failed ? (
                <div className="banner attn mt-s" role="alert"><Icon name="alert" /><div><b>Meta's reason:</b> {c.errorMessage ?? "Meta gave none."}</div></div>
            ) : (
                <p className="mt-s">Meta reviews the ad before it starts spending. The Ads page shows how it does.</p>
            )}
        </Modal>
    );
}
