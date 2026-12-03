import { useMutation } from "@tanstack/react-query";
import { fileNameOf, saveBlob } from "@/api/download";
import { http } from "@/api/http";
import type { Schemas } from "@/api/types";

export type PermissionLetter = Schemas["SocialPermissionLetterRequest"];
export type SendPermissionLetterBody = Schemas["SendSocialPermissionLetterRequest"];

/** The longest each part of the letter may be (the API's limits), so the form can say so while it is typed. */
export const LETTER_LIMITS = { clientName: 150, projectTitle: 200, whatIsShared: 1000, credit: 200, message: 1000 };

const LETTER = "/social/permission-letter";

/** Makes the letter as a PDF and saves it under the name the API gives it (social:manage). Nothing of the letter is kept. */
export function useDownloadPermissionLetter() {
    return useMutation({
        mutationFn: async (letter: PermissionLetter) => {
            const response = await http.post<Blob>(`${LETTER}/pdf`, letter, { responseType: "blob" });
            saveBlob(response.data, fileNameOf(response.headers["content-disposition"]) ?? "permission-letter.pdf");
        },
    });
}

/** Emails the letter to the client with its PDF attached (social:manage). */
export function useSendPermissionLetter() {
    return useMutation({
        mutationFn: async (body: SendPermissionLetterBody) => { await http.post(`${LETTER}/send`, body); },
    });
}
