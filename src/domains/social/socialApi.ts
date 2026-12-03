import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";
import type { NumberShape } from "@/shared/format/limits";

export type SocialSettings = Schemas["SocialSettingsResponse"];
export type SocialSettingsBody = Schemas["UpdateSocialSettingsRequest"];
export type SocialBrandingBody = Schemas["UpdateSocialBrandingRequest"];
export type SocialLogo = Schemas["SocialLogoResponse"];
export type SocialConnection = Schemas["SocialConnectionResponse"];
export type SocialAccount = Schemas["SocialAccountResponse"];

/** The days media is kept, typed as a whole number; its range is the API's, checked by the form so it can say so. */
export const RETENTION_DAYS: NumberShape = { digits: 4, decimals: 0 };

/** Whether media is kept as uploaded, and for how many days (any social media permission). */
export function useSocialSettings() {
    return useQuery({ queryKey: keys.social.settings, queryFn: async () => (await http.get<SocialSettings>("/social/settings")).data });
}

/** Changes the media settings (social:publish); the API answers with what it now holds. */
export function useSaveSocialSettings() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: SocialSettingsBody) => (await http.put<SocialSettings>("/social/settings", body)).data,
        onSuccess: (saved) => queryClient.setQueryData(keys.social.settings, saved),
    });
}

/** Changes the logo and the closing line (social:publish); both are sent each time, and the API answers with the settings as they now are. */
export function useSaveSocialBranding() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: SocialBrandingBody) => (await http.put<SocialSettings>("/social/settings/branding", body)).data,
        onSuccess: (saved) => {
            queryClient.setQueryData(keys.social.settings, saved);
            // a picture that is the logo is kept like one in a post: the library says so
            void queryClient.invalidateQueries({ queryKey: keys.social.assets.lists });
        },
    });
}

/** The connected accounts as last checked, and what is wrong with the connection (any social media permission). */
export function useSocialConnection() {
    return useQuery({ queryKey: keys.social.connection, queryFn: async () => (await http.get<SocialConnection>("/social/connection")).data });
}

/** Asks Meta how the connection is now (social:publish); its answer replaces what the page shows. */
export function useCheckSocialConnection() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => (await http.post<SocialConnection>("/social/connection/check")).data,
        onSuccess: (checked) => queryClient.setQueryData(keys.social.connection, checked),
    });
}
