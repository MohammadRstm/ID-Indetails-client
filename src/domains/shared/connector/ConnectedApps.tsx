import { errorMessage } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import LoadError from "@/shared/components/Feedback/LoadError";
import { toast } from "@/shared/components/Feedback/toast";
import { SwitchRow } from "@/shared/components/Forms/Filters";
import { fmtDateY, relTime } from "@/shared/format/time";
import { useConnections, useDisconnect, type ConnectorConnection } from "./connectorApi";

/** The apps the signed-in person connected (Claude, ChatGPT), on their own profile. Nothing shows until there is one. */
export default function ConnectedApps() {
    const connections = useConnections();
    const failed = loadFailed(connections);
    if (!failed && !connections.data?.length) return null;
    return (
        <div className="panel mt">
            <div className="panel-head">
                <div>
                    <div className="panel-title">Connected apps</div>
                    <div className="panel-sub">They see and change here what you can. Disconnect one and its next request is refused.</div>
                </div>
            </div>
            <div className="panel-body">
                {failed ? <LoadError error={connections.error} retry={() => connections.refetch()} what="your connected apps" />
                    : connections.data?.map((c) => <Connection key={c.id} connection={c} />)}
            </div>
        </div>
    );
}

function Connection({ connection: c }: { connection: ConnectorConnection }) {
    const disconnect = useDisconnect();
    const end = () => disconnect.mutate(c.id, {
        onSuccess: () => toast({ text: `${c.name} is disconnected` }),
        onError: (e) => toast({ text: `${c.name} wasn't disconnected`, sub: errorMessage(e), icon: "alert" }),
    });
    return (
        <SwitchRow title={c.name} description={`Connected ${fmtDateY(c.connectedAt)} · last used ${relTime(c.lastUsedAt)}`}
            control={<button className="btn btn-sm" disabled={disconnect.isPending} onClick={end} aria-label={`Disconnect ${c.name}`}>{disconnect.isPending ? "Disconnecting…" : "Disconnect"}</button>} />
    );
}
