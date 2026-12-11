import { useEffect, useState } from "react";
import { errorMessage } from "@/api/errors";
import { anonymous } from "@/api/http";
import { FieldError } from "@/shared/components/Forms/Field";

/** The demo API's GET/POST /api/demo/reset (left out of the OpenAPI document, so written here). */
type Reset = { state: "idle" | "queued" | "running" | "done" | "failed"; at: string | null };

/**
 * The demo server only, beside "Sign in as": puts back the lead's clean data and files (the API's docs/demo.md, "Reset").
 * It takes the reset container a little while; the button says how it goes, and when it is done the page starts afresh
 * on the sign-in page, since the sessions were put back with the data and everyone is signed out.
 */
/** When it is done: the sign-in page, loaded afresh. */
const startAfresh = () => window.location.assign("/login");

export default function DemoReset({ onDone = startAfresh }: { onDone?: () => void }) {
    const [state, setState] = useState<"idle" | "asking" | Reset["state"]>("idle");
    const [seconds, setSeconds] = useState(0);
    const [error, setError] = useState<string>();
    const waiting = state === "asking" || state === "queued" || state === "running";

    async function start() {
        setError(undefined);
        setSeconds(0);
        setState("asking");
        try {
            setState((await anonymous<Reset>("post", "/demo/reset")).state);
        } catch (failure) {
            setError(errorMessage(failure));
            setState("idle");
        }
    }

    // while it waits or runs: how it goes, every two seconds
    useEffect(() => {
        if (state !== "queued" && state !== "running") return;
        const timer = window.setInterval(async () => {
            setSeconds((s) => s + 2);
            try {
                const now = await anonymous<Reset>("get", "/demo/reset");
                if (now.state === "done") onDone();
                else setState(now.state);
            } catch {
                // the API is busy with the database being put back: ask again
            }
        }, 2000);
        return () => window.clearInterval(timer);
    }, [state, onDone]);

    return (
        <div className="stack" style={{ gap: 6 }}>
            <button type="button" className="btn btn-block" disabled={waiting} onClick={() => void start()}>
                {state === "asking" ? "Starting the reset…"
                    : state === "queued" ? "Reset asked for…"
                    : state === "running" ? `Resetting the demo… ${seconds} s`
                    : "Reset demo"}
            </button>
            {waiting ? (
                <p className="hint" role="status">Putting back the demo's data and files as they were. Everyone is signed out when it's done.</p>
            ) : (
                <p className="hint">Puts back the demo's data and files as they were, and signs everyone out.</p>
            )}
            <FieldError message={state === "failed" ? "The reset failed. Try again, or ask the demo's owner to look at the server." : error} />
        </div>
    );
}
