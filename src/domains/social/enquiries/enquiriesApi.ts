import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys, useInvalidate } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type Enquiries = Schemas["SocialEnquiriesResponse"];
export type EnquiryRow = Schemas["SocialEnquiryRowResponse"];
export type Enquiry = Schemas["SocialEnquiryResponse"];
export type EnquiryUpdate = Schemas["UpdateSocialEnquiryRequest"];
export type EnquiryStatus = Schemas["SocialLeadStatus"];

const ENQUIRIES = "/social/enquiries";

export type EnquiriesParams = { status?: EnquiryStatus; search?: string; page: number; pageSize: number };

/** A page of the website's enquiries, newest first, with how many are new (social_enquiries:view). Empty filters are left out. */
export function useEnquiries(params: EnquiriesParams) {
    const asked = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")) as EnquiriesParams;
    return useQuery({
        queryKey: keys.social.enquiries.list(asked),
        queryFn: async () => (await http.get<Enquiries>(ENQUIRIES, { params: asked })).data,
        placeholderData: keepPreviousData,
    });
}

/** One enquiry with its whole message. */
export function useEnquiry(id: number | null) {
    return useQuery({
        queryKey: keys.social.enquiries.one(id ?? 0),
        queryFn: async () => (await http.get<Enquiry>(`${ENQUIRIES}/${id}`)).data,
        enabled: id != null,
    });
}

/** How an enquiry was handled: its status, a note, and the client it became (only with became_client). */
export function useUpdateEnquiry(id: number) {
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (body: EnquiryUpdate) => (await http.patch<Enquiry>(`${ENQUIRIES}/${id}`, body)).data,
        onSuccess: () => { void invalidate(keys.social.enquiries.all); },
    });
}

/**
 * Where an enquiry came from, in words. The API names a platform only for a link Hourline tagged; anything else is
 * the source its link named, or not known, which is never the same as "not from social media".
 */
export function arrivedBy(e: Pick<EnquiryRow, "platform" | "paid" | "campaignName" | "source">): string {
    if (e.platform) {
        const platform = e.platform === "instagram" ? "Instagram" : "Facebook";
        return `${platform}${e.paid ? " ad" : ""}${e.campaignName ? ` · ${e.campaignName}` : " · bio link"}`;
    }
    return e.source ? `A link tagged “${e.source}”` : "Not known";
}
