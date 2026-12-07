import { Link } from "react-router";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import CharCount from "@/shared/components/Forms/CharCount";
import { Toggle } from "@/shared/components/Forms/Filters";
import { FieldError } from "@/shared/components/Forms/Field";
import Icon from "@/shared/icons/Icon";
import { PlatformName } from "../PlatformLogo";
import ClosingLineButton from "./ClosingLineButton";
import { PLACEMENT_LABEL, whereOf, type DraftTarget } from "./postRules";
import type { Placement, SocialPostAccount, SocialPostLimits } from "./postsApi";

type Props = {
    accounts: SocialPostAccount[];
    limits: SocialPostLimits;
    targets: DraftTarget[];
    /** A refusal of the API's to show under the list. */
    error: string | undefined;
    /** The company's closing line, which a place's own text can add. */
    closingLine?: string | null;
    onChange: (targets: DraftTarget[]) => void;
};

const NEEDS: Record<SocialPostAccount["status"], string | null> = {
    ok: null,
    needs_attention: "needs attention before anything can be posted to it.",
    disconnected: "is no longer connected.",
};

/**
 * Where the post goes: each connected account with a tick for each place on it (a post, a story, a reel). An account that
 * can't be posted to is shown with a link to Accounts, and can only be unticked. A ticked place can carry its own text.
 */
export default function TargetPicker({ accounts, limits, targets, error, closingLine, onChange }: Props) {
    const find = (accountId: number, placement: Placement) => targets.find((t) => t.accountId === accountId && t.placement === placement);
    const set = (accountId: number, placement: Placement, change: Partial<DraftTarget> | null) => {
        const rest = targets.filter((t) => !(t.accountId === accountId && t.placement === placement));
        onChange(change ? [...rest, { accountId, placement, own: false, caption: "", ...find(accountId, placement), ...change }] : rest);
    };

    if (accounts.length === 0) {
        return <p className="muted">No account is connected yet. <Link className="link" to="/social/accounts">Open Accounts</Link></p>;
    }

    return (
        <div className="post-accounts">
            {accounts.map((account) => {
                const needs = NEEDS[account.status];
                const placements = account.placements;
                return (
                    <fieldset key={account.id} className="post-account">
                        <legend>{account.name} · <PlatformName platform={account.platform} size={14} /></legend>
                        <div className="row wrap">
                            {placements.map((placement) => {
                                const target = find(account.id, placement);
                                return (
                                    <label key={placement} className="post-tick">
                                        <input type="checkbox" checked={!!target} disabled={!!needs && !target}
                                            onChange={(e) => set(account.id, placement, e.target.checked ? {} : null)} />
                                        {PLACEMENT_LABEL[placement]}
                                    </label>
                                );
                            })}
                        </div>
                        {needs && (
                            <div className="err" role="note"><Icon name="alert" />
                                <span>{account.name} {needs} <Link className="link" to="/social/accounts">Open Accounts</Link></span>
                            </div>
                        )}
                        {placements.map((placement) => {
                            const target = find(account.id, placement);
                            if (!target) return null;
                            const where = whereOf(account.platform, placement);
                            const max = account.platform === "instagram" ? limits.instagramCaption : limits.facebookCaption;
                            return (
                                <div key={placement} className="post-own" role="group" aria-label={`${where} on ${account.name}`}>
                                    <div className="row">
                                        <Toggle checked={target.own} label={`Its own text for the ${where}`} onChange={(own) => set(account.id, placement, { own })} />
                                        <span>Its own text <span className="muted">({where})</span></span>
                                    </div>
                                    {target.own && (
                                        <>
                                            <AutoGrowTextarea className="textarea" minRows={3} maxRows={10} value={target.caption} aria-label={`Text for the ${where} on ${account.name}`}
                                                placeholder="Leave empty to use the post's text"
                                                onChange={(e) => set(account.id, placement, { caption: e.target.value })} />
                                            <CharCount length={target.caption.length} max={max} />
                                            <ClosingLineButton line={closingLine} text={target.caption} label={`Add the closing line to the text for the ${where} on ${account.name}`}
                                                onChange={(caption) => set(account.id, placement, { caption })} />
                                        </>
                                    )}
                                </div>
                            );
                        })}
                    </fieldset>
                );
            })}
            <FieldError message={error} />
        </div>
    );
}
