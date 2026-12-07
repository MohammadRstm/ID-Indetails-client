import { useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type SocialCalendar = Schemas["SocialCalendarResponse"];
export type CalendarPost = Schemas["SocialCalendarPostResponse"];
export type SocialGrid = Schemas["SocialGridResponse"];
export type GridPost = Schemas["SocialGridPostResponse"];

/** The posts that go or went out from one company day to another, both included (any social media permission; at most 62 days). */
export function useSocialCalendar(from: string, to: string, enabled = true) {
    return useQuery({
        queryKey: keys.social.calendar.range(from, to),
        queryFn: async () => (await http.get<SocialCalendar>("/social/calendar", { params: { from, to } })).data,
        enabled,
    });
}

/** The Instagram profile as it will look: the posts still to come, then the ones already out (any social media permission). */
export function useSocialGrid(enabled = true) {
    return useQuery({
        queryKey: keys.social.calendar.grid,
        queryFn: async () => (await http.get<SocialGrid>("/social/calendar/grid")).data,
        enabled,
    });
}
