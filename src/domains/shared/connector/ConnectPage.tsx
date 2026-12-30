import { useSearchParams } from "react-router";
import { isStatus } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { fullName, useCurrentUser, useSession } from "@/app/session/useSession";
import { useAppName } from "@/shared/brand";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import Icon from "@/shared/icons/Icon";
import { useAnswerApp, useConnectorApp } from "./connectorApi";
import ConnectorFrame from "./ConnectorFrame";

/** What the person is agreeing to, in the order they would ask it. */
const TERMS = [
    "It sees what you can see here, and what it reads goes to the app you're connecting. Nobody's pay is ever included.",
    "It makes everyday changes when you ask it to. Anything Proton would ask you to confirm, you confirm there too.",
    "You can disconnect it at any time, from your profile.",
    "Allow it only if you just asked for this in your own account there. Someone else's link would connect their account as you.",
];

/**
 * Where Claude or ChatGPT sends someone to let it use the app as them (the API's docs/connector.md). They are signed
 * in here first; their yes or no goes to the API with everything the app sent, and the API says where to go next.
 */
export default function ConnectPage() {
    const [params] = useSearchParams();
    const permissions = usePermissions();
    const appName = useAppName();
    const allowed = permissions.has(P.CONNECTOR_USE);
    const clientId = params.get("client_id") ?? "";
    const app = useConnectorApp(clientId, allowed && clientId !== "");

    if (!allowed) {
        return (
            <Stop title={`You can't connect an app to ${appName}`}
                text="Your permissions don't include connecting Claude or ChatGPT. If you need it, ask a super admin." />
        );
    }
    if (!clientId || isStatus(app.error, 404)) {
        return (
            <Stop title="This app can't be connected"
                text={`It isn't one ${appName} knows, or the link is incomplete. Start again from Claude or ChatGPT.`} />
        );
    }
    return (
        <ConnectorFrame>
            {loadFailed(app) ? <LoadError error={app.error} retry={() => app.refetch()} what="the app" />
                : !app.data ? <SkeletonLines lines={5} /> : <Question app={app.data.name} params={params} />}
        </ConnectorFrame>
    );
}

function Stop({ title, text }: { title: string; text: string }) {
    return (
        <ConnectorFrame>
            <h1 className="connect-h">{title}</h1>
            <p className="muted">{text}</p>
        </ConnectorFrame>
    );
}

function Question({ app, params }: { app: string; params: URLSearchParams }) {
    const me = useCurrentUser();
    const { signOut } = useSession();
    const appName = useAppName();
    const answer = useAnswerApp();
    // the browser is on its way back to the app: nothing here is pressed twice
    const leaving = answer.isPending || answer.isSuccess;

    const reply = (allow: boolean) =>
        answer.mutate({
            allow,
            clientId: params.get("client_id") ?? "",
            redirectUri: params.get("redirect_uri") ?? "",
            responseType: params.get("response_type") ?? "",
            codeChallenge: params.get("code_challenge") ?? "",
            codeChallengeMethod: params.get("code_challenge_method") ?? "",
            resource: params.get("resource"),
            state: params.get("state"),
        }, { onSuccess: ({ redirectTo }) => window.location.assign(redirectTo) });

    return (
        <>
            <h1 className="connect-h">Let {app} use {appName} as you?</h1>
            <ul className="connect-terms">
                {TERMS.map((term) => <li key={term}><Icon name="check" />{term}</li>)}
            </ul>
            <p className="muted connect-me">
                Signed in as <b>{fullName(me)}</b> ({me.email}).{" "}
                <button type="button" className="link" disabled={leaving} onClick={() => signOut()}>Use another account</button>
            </p>
            {answer.error && <div className="err" role="alert"><Icon name="alert" /><span><ErrorMessage error={answer.error} /></span></div>}
            <div className="connect-foot">
                <button className="btn" disabled={leaving} onClick={() => reply(false)}>Don't allow</button>
                <button className="btn btn-primary" disabled={leaving} onClick={() => reply(true)}>
                    {leaving && answer.variables?.allow ? "Connecting…" : "Allow"}
                </button>
            </div>
        </>
    );
}
