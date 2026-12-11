import { useState } from "react";
import { loadFailed } from "@/api/queryState";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import Field from "@/shared/components/Forms/Field";
import { Segmented } from "@/shared/components/Forms/Filters";
import Select from "@/shared/components/Forms/Select";
import Modal from "@/shared/components/Overlays/Modal";
import Icon from "@/shared/icons/Icon";
import { DRAFT_BLOCKER, pairName, usd, useDraftEstimate, useStartDrafting, type DraftRequest, type ObjectivePair } from "../leadSearchApi";

/** What drafting is asked for: one market in one language, or where the objectives are thin. */
export type DraftAsk = { market: string; language: string } | "gaps";

type Mode = "gaps" | "pair";

const keyOf = (p: { market: string; language: string }) => `${p.market}:${p.language}`;
const activeText = (n: number) => (n === 0 ? "none active" : `${n} active`);

/**
 * Asks Claude to draft objectives (lead_search:run), after saying what it costs. Claude is given the profile and the
 * objectives, nothing else. Its drafts are added switched off, for someone to read, then switch on or discard.
 */
export default function DraftWindow({ ask, pairs, onClose }: { ask: DraftAsk; pairs: ObjectivePair[]; onClose: () => void }) {
    const estimate = useDraftEstimate(true);
    const start = useStartDrafting();
    const gaps = pairs.filter((p) => p.gap).sort((a, b) => a.active - b.active);
    const [mode, setMode] = useState<Mode>(ask === "gaps" ? "gaps" : "pair");
    const [pair, setPair] = useState(ask === "gaps" ? keyOf(gaps[0] ?? pairs[0] ?? { market: "", language: "" }) : keyOf(ask));
    const [count, setCount] = useState("3");
    const e = estimate.data;
    const chosen = pairs.find((p) => keyOf(p) === pair);
    const counts = Array.from({ length: e?.maxForPair ?? 5 }, (_, i) => String(i + 1));

    function submit() {
        const body: DraftRequest = mode === "gaps" || !chosen ? {} : { market: chosen.market, language: chosen.language, count: Number(count) };
        start.mutate(body, { onSuccess: () => { toast({ text: "Drafting started. You are told when it ends.", icon: "checkCircle" }); onClose(); } });
    }

    return (
        <Modal size="md" title="Suggest objectives" onClose={onClose}
            sub="Claude drafts objectives from the company profile and the objectives, and is given nothing else."
            foot={
                <>
                    <div className="grow">{start.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={start.error} /></span> : null}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={!e?.canStart || start.isPending || (mode === "pair" && !chosen)} onClick={submit}>
                        {e ? `Draft, about ${usd(e.estimateUsd)}` : "Draft"}
                    </button>
                </>
            }>
            <Field id="lsd-mode" label="Draft for">
                <Segmented value={mode} onChange={setMode} aria-label="Draft for" options={[
                    { value: "gaps", label: "Where objectives are thin" },
                    { value: "pair", label: "One market and language" },
                ]} />
            </Field>
            {mode === "gaps" ? (
                <div className="mt-s">
                    {gaps.length === 0 ? (
                        <p>Every market and language has at least two active objectives, so Claude drafts for services and kinds of project no objective covers.</p>
                    ) : (
                        <>
                            <p>Up to {e?.maxForGaps ?? 12} drafts, first for these markets and languages:</p>
                            <ul className="lp-points" aria-label="Thin markets and languages">
                                {gaps.map((p) => <li key={keyOf(p)}><Icon name="target" /><span>{pairName(p.marketName, p.language)} <span className="muted">· {activeText(p.active)}</span></span></li>)}
                            </ul>
                            <p className="hint">Then for services and kinds of project no objective covers.</p>
                        </>
                    )}
                </div>
            ) : (
                <div className="grid g-2 mt-s">
                    <Field id="lsd-pair" label="Market and language">
                        <Select id="lsd-pair" aria-label="Market and language" value={pair} onChange={setPair}
                            options={pairs.map((p) => ({ value: keyOf(p), label: `${pairName(p.marketName, p.language)} · ${activeText(p.active)}` }))} />
                    </Field>
                    <Field id="lsd-count" label="Drafts, at most">
                        <Select id="lsd-count" aria-label="Drafts, at most" value={count} onChange={setCount} options={counts.map((c) => ({ value: c, label: c }))} />
                    </Field>
                </div>
            )}
            <p className="hint mt-s">
                Drafts are checked like objectives written by hand, and one that repeats a query is dropped, so Claude may add fewer, or none.
                They are added switched off: read each one, then switch it on or discard it.
            </p>
            {loadFailed(estimate) ? <LoadError error={estimate.error} retry={() => estimate.refetch()} what="the estimate" />
                : !e ? <SkeletonLines lines={2} /> : (
                    <>
                        {!e.canStart && (
                            <div className="banner attn mt-s" role="alert">
                                <Icon name="alert" />
                                <div>{(e.blocker && DRAFT_BLOCKER[e.blocker]) ?? "It can't start now."}</div>
                            </div>
                        )}
                        <p className="mt-s">
                            About <b>{usd(e.estimateUsd)}</b>, and at most {usd(e.mostItCanSpendUsd)}. This month {usd(e.month.spentUsd)} of {usd(e.month.capUsd)} is
                            spent, {usd(e.month.leftUsd)} left.
                        </p>
                    </>
                )}
        </Modal>
    );
}
