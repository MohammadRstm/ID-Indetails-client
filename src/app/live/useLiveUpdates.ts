import { HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { refreshSession, sessionExpired } from "@/api/http";
import { keys } from "@/api/keys";
import { secondsLeft } from "@/api/tokenExpiry";
import { tokenStore } from "@/api/tokenStore";
import { refreshDiscussion } from "@/portal/discussion/discussionApi";

/** Which chat changed: a team's, the direct chat with a person, Announcements, or a custom group. */
export type LiveChat = { teamId?: number | null; userId?: number | null; announcements?: boolean; groupId?: number | null };

/** The thread's key of the chat a signal names (as messagesApi keys it). */
const threadOf = (chat?: LiveChat) =>
    chat?.teamId ? `group-${chat.teamId}` : chat?.userId ? `dm-${chat.userId}` : chat?.groupId ? `custom-${chat.groupId}` : chat?.announcements ? "announcements" : null;

const RETRY_MS = 15_000;
/** The client discussions of every project, as the staff's pages key them. */
const DISCUSSIONS = ["portal-discussion", "staff"] as const;
/** What a change to a social media post reloads: the posts, the calendar with its grid, the library (which says what is in a post), and the campaigns and ideas (which count posts). */
const SOCIAL = [keys.social.posts.all, keys.social.calendar.all, keys.social.assets.lists, keys.social.campaigns.all, keys.social.ideas] as const;

/** A token good for the next minute, refreshed first when it isn't. */
async function freshToken(): Promise<string> {
    const token = tokenStore.get();
    if (token && secondsLeft(token) > 60) return token;
    try {
        const auth = await refreshSession();
        // no session left: sign out, rather than retry (and spend the sign-in rate limit) forever
        if (!auth) sessionExpired();
        return auth?.accessToken ?? "";
    } catch {
        // offline or refused for now: the connection tries again later
        return "";
    }
}

/**
 * The live connection (the API's /hubs/live). It only says that something changed: the bell ("notifications"), a
 * chat ("messages"), a project's client discussion ("portal") or a social media post ("social"), and the pages then reload it through the API. An
 * open connection is also what shows the person as online.
 */
export function useLiveUpdates(userId: number) {
    const queryClient = useQueryClient();

    // one connection per person: when another tab signs in as someone else, this one starts again as them,
    // since the hub knows who is online, and whose signals to send, by the connection
    useEffect(() => {
        const connection = new HubConnectionBuilder()
            .withUrl("/hubs/live", { accessTokenFactory: freshToken })
            .withAutomaticReconnect()
            .configureLogging(LogLevel.None)
            .build();
        const refresh = (...keys: (string | readonly unknown[])[]) =>
            keys.forEach((key) => void queryClient.invalidateQueries({ queryKey: typeof key === "string" ? [key] : key }));
        let stopped = false;
        let connectedBefore = false;
        let retry: ReturnType<typeof setTimeout> | undefined;

        connection.on("notifications", () => refresh("notifications"));
        connection.on("messages", () => refresh("messages"));
        // a social media post changed (no payload): open pages load their posts again instead of asking every few seconds
        connection.on("social", () => refresh(...SOCIAL));
        // someone received or read messages: their ticks, "Seen by" and the chats' last messages (never the badge,
        // whose loading is what marks messages received)
        connection.on("receipts", (chat?: LiveChat) => {
            const key = threadOf(chat);
            refresh(key ? ["messages", "thread", key] : ["messages", "thread"], ["messages", "receipts"], ["messages", "conversations"]);
        });
        // one project's discussion: its summary, its chat and the thread on screen; without a project, all of them
        connection.on("portal", (change?: { projectId?: number }) => {
            if (change?.projectId) refreshDiscussion(queryClient, "staff", change.projectId);
            else refresh(DISCUSSIONS);
        });
        // anything may have changed while the connection was down
        connection.onreconnected(() => refresh("notifications", "messages", DISCUSSIONS, ...SOCIAL));
        // the automatic retries gave up (the API was down for a while): keep trying, slowly
        connection.onclose(() => { if (!stopped) retry = setTimeout(start, RETRY_MS); });

        function start() {
            if (stopped || connection.state !== HubConnectionState.Disconnected) return;
            connection.start().then(() => {
                // after a break, anything may have changed; the first time, the pages have only just loaded
                if (connectedBefore) refresh("notifications", "messages", DISCUSSIONS, ...SOCIAL);
                connectedBefore = true;
            }).catch(() => {
                if (!stopped) retry = setTimeout(start, RETRY_MS);
            });
        }
        start();

        return () => {
            stopped = true;
            clearTimeout(retry);
            void connection.stop();
        };
    }, [queryClient, userId]);
}
