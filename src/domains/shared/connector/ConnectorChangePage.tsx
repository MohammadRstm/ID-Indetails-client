import { useParams } from "react-router";
import { isStatus } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import NotAuthorized from "@/app/pages/NotAuthorized";
import NotFound from "@/app/pages/NotFound";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { useConnectorChange, useDecideChange, type ConnectorChange } from "./connectorApi";
import ConnectorFrame from "./ConnectorFrame";

/**
 * A sensitive change asked for in Claude or ChatGPT, on a page of its own: the same card as in the chat, for when the
 * chat can't show it. Only the person who asked for it reaches it.
 */
export default function ConnectorChangePage() {
    const { id = "" } = useParams();
    return usePermissions().has(P.CONNECTOR_USE) ? <Change id={id} /> : <NotAuthorized />;
}

function Change({ id }: { id: string }) {
    const change = useConnectorChange(id);
    if (isStatus(change.error, 404)) return <NotFound what="change" />;
    return (
        <ConnectorFrame>
            {loadFailed(change) ? <LoadError error={change.error} retry={() => change.refetch()} what="the change" />
                : !change.data ? <SkeletonLines lines={5} /> : <Card change={change.data} />}
        </ConnectorFrame>
    );
}

function Card({ change }: { change: ConnectorChange }) {
    const decide = useDecideChange(change.id);
    const open = change.status === "pending";
    return (
        <div className={cx("proton-action", !open && "closed", open && (change.irreversible || change.check) && "strong")} role="group" aria-label={change.title}>
            <div className="proton-action-head">
                <span className="proton-action-kicker">{change.status === "succeeded" ? "Change made" : `Asked for in ${change.app}`}</span>
            </div>
            <h1 className="proton-action-title">{change.title}</h1>
            <dl className="proton-action-changes">
                {change.changes.map((line) => (
                    <div key={line.label}>
                        <dt>{line.label}</dt>
                        <dd>
                            {line.before != null && <><s className="muted">{line.before}</s>{" → "}</>}
                            {line.after}
                        </dd>
                    </div>
                ))}
            </dl>
            {change.reach && <div className="proton-action-note">{change.reach}</div>}
            {change.irreversible && <div className="proton-action-note neg">This can't be undone.</div>}
            {change.note && <div className="muted proton-action-note">{change.note}</div>}
            {open && change.check && <div className="proton-action-phrase">Check this is right before you confirm: <b>{change.check}</b></div>}
            {change.message && (
                <div className={cx("proton-action-outcome", (open || change.status === "failed") && "neg")} role="status">{change.message}</div>
            )}
            {decide.error && <div className="err" role="alert"><Icon name="alert" /><span><ErrorMessage error={decide.error} /></span></div>}
            {open ? (
                <div className="proton-action-foot">
                    <button className="btn" disabled={decide.isPending} onClick={() => decide.mutate("cancel")}>Cancel</button>
                    <button className="btn btn-primary" disabled={decide.isPending} onClick={() => decide.mutate("confirm")}>
                        {decide.isPending && decide.variables === "confirm" ? "Working…" : "Confirm"}
                    </button>
                </div>
            ) : (
                <div className="proton-action-foot">
                    <span className="muted proton-action-hint">You can go back to {change.app}.</span>
                    {change.link && <a className="btn btn-sm" href={change.link}>Open</a>}
                </div>
            )}
        </div>
    );
}
