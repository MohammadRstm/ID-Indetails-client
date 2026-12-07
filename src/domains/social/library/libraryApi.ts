import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type SocialAssets = Schemas["SocialAssetsResponse"];
export type SocialAsset = Schemas["SocialAssetResponse"];
export type SocialAssetDetail = Schemas["SocialAssetDetailResponse"];
export type SocialAssetBody = Schemas["UpdateSocialAssetRequest"];
export type WebsitePicturesProject = Schemas["WebsitePicturesProjectResponse"];
export type WebsitePicture = Schemas["WebsitePictureResponse"];
export type ProjectPictures = Schemas["ProjectPicturesResponse"];
export type ProjectPicture = Schemas["ProjectPictureResponse"];

export const ASSETS = "/social/assets";

/** Items on a page of the library. */
export const LIBRARY_PAGE_SIZE = 60;

/** The most website pictures that can be brought in at once (the API's limit). */
export const IMPORT_LIMIT = 50;

/** The most pictures of a project that can be brought in at once (the API's limit). */
export const PROJECT_IMPORT_LIMIT = 30;

/** The longest each text of an item may be (the API's limits), so the form can say so while it is typed. */
export const ASSET_LIMITS = { name: 200, note: 500, credit: 150 };

/** Waits in milliseconds, so a test can shorten them: how often the list is asked again while an item is being prepared. */
export const LIBRARY_MS = { poll: 3000 };

export type LibrarySource = "all" | "upload" | "website" | "project";

/** Which kind of item a list shows: both, only pictures or only videos. */
export type LibraryKind = "all" | "photo" | "video";

/** The choices of kind, as chips. */
export const KINDS: { value: LibraryKind; label: string }[] = [
    { value: "all", label: "All" },
    { value: "photo", label: "Pictures" },
    { value: "video", label: "Videos" },
];

/** The file endings of the videos the library takes (the API's own); a list of the accepted endings has them only while the server takes videos. */
export const VIDEO_EXTENSIONS = ["mp4", "m4v", "mov"];

export type LibraryQuery = {
    search: string;
    source: LibrarySource;
    /** Pictures, videos or both; left out, both. */
    kind?: LibraryKind;
    page: number;
    /** Only the pictures that are ready, as a post's picker lists them. */
    ready?: boolean;
};

type ListParams = { search?: string; source?: "upload" | "website" | "project"; kind?: "photo" | "video"; status?: "ready"; page: number; pageSize: number };

const paramsOf = ({ search, source, kind = "all", page, ready }: LibraryQuery): ListParams => ({
    ...(search ? { search } : {}),
    ...(source === "all" ? {} : { source }),
    ...(kind === "all" ? {} : { kind }),
    ...(ready ? { status: "ready" as const } : {}),
    page,
    pageSize: LIBRARY_PAGE_SIZE,
});

/** An item still being prepared by the API: its working copy and thumbnail aren't there yet. */
export const isPreparing = (asset: SocialAsset) => asset.status === "processing";

/**
 * A page of the media library (any social media permission), newest first. While anything on it is being prepared it is
 * asked again every few seconds, until nothing is.
 */
export function useSocialAssets(query: LibraryQuery) {
    const params = paramsOf(query);
    return useQuery({
        queryKey: keys.social.assets.list(params),
        queryFn: async () => (await http.get<SocialAssets>(ASSETS, { params })).data,
        placeholderData: keepPreviousData,
        refetchInterval: (q) => (q.state.data?.items.some(isPreparing) ? LIBRARY_MS.poll : false),
    });
}

/** One item, with a link to its larger working copy to preview. */
export function useSocialAsset(id: number | null) {
    return useQuery({
        queryKey: keys.social.assets.one(id ?? 0),
        queryFn: async () => (await http.get<SocialAssetDetail>(`${ASSETS}/${id}`)).data,
        enabled: id != null,
    });
}

/** Saves an item's name, note and credit (social:manage). */
export function useUpdateSocialAsset(id: number) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (body: SocialAssetBody) => (await http.put<SocialAsset>(`${ASSETS}/${id}`, body)).data,
        onSuccess: (asset) => {
            queryClient.setQueryData<SocialAssetDetail>(keys.social.assets.one(id), (detail) => detail && { ...detail, asset });
            void queryClient.invalidateQueries({ queryKey: keys.social.assets.lists });
        },
    });
}

/** Deletes an item and its files for everyone (social:manage). */
export function useDeleteSocialAsset(id: number) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => { await http.delete(`${ASSETS}/${id}`); },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: keys.social.assets.lists });
        },
    });
}

/** A short-lived link to the item's working copy, or to its original while it is kept. */
export async function getAssetLink(id: number, original: boolean) {
    return (await http.get<Schemas["SocialAssetLinkResponse"]>(`${ASSETS}/${id}/link`, { params: { original } })).data;
}

/** Saves what a signed link points to: the link is a download, not a page. */
export function saveLink(url: string, fileName: string) {
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.style.display = "none";
    document.body.append(a);
    a.click();
    a.remove();
}

/** The website's published projects with their pictures, and which are already in the library (social:manage). */
export function useWebsitePictures() {
    return useQuery({
        queryKey: keys.social.assets.websitePictures,
        queryFn: async () => (await http.get<WebsitePicturesProject[]>(`${ASSETS}/website-pictures`)).data,
        // what is in the library changes under it: it is asked again each time the window opens
        staleTime: 0,
    });
}

/** Brings website pictures into the library (social:manage); the API answers with the items it added. */
export function useImportWebsitePictures() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async (fileIds: number[]) => (await http.post<SocialAsset[]>(`${ASSETS}/website-pictures/import`, { fileIds })).data,
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: keys.social.assets.lists });
            void queryClient.invalidateQueries({ queryKey: keys.social.assets.websitePictures });
        },
    });
}

/** A Design project's JPEG, PNG and WebP pictures, and which the library already has (social:manage, and the right to open the project's files). */
export function useProjectPictures(projectId: number | null) {
    return useQuery({
        queryKey: keys.social.assets.projectPictures(projectId ?? 0),
        queryFn: async () => (await http.get<ProjectPictures>(`${ASSETS}/project-pictures/${projectId}`)).data,
        enabled: projectId != null,
        // what is in the library changes under it: it is asked again each time the project is opened
        staleTime: 0,
        // a refusal (the project isn't theirs to open) is final: asking again changes nothing
        retry: false,
    });
}

/** Brings a project's pictures into the library (social:manage); the API answers with the items it added. */
export function useImportProjectPictures() {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async ({ projectId, itemIds }: { projectId: number; itemIds: number[] }) =>
            (await http.post<SocialAsset[]>(`${ASSETS}/project-pictures/import`, { projectId, itemIds })).data,
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: keys.social.assets.lists });
            void queryClient.invalidateQueries({ queryKey: [...keys.social.assets.all, "project-pictures"] });
        },
    });
}

/**
 * A new item, shown at once: put first on the library's first page (as it was uploaded, not searched for), and the
 * lists are asked again for the API's own order and counts.
 */
export function showUploaded(queryClient: QueryClient, asset: SocialAsset) {
    for (const cached of queryClient.getQueryCache().findAll({ queryKey: keys.social.assets.lists })) {
        const params = cached.queryKey[3] as ListParams;
        if (params.page !== 1 || params.search || params.status || params.source === "website" || params.source === "project") continue;
        if (params.kind && params.kind !== asset.kind) continue;
        queryClient.setQueryData<SocialAssets>(cached.queryKey, (list) => list && !list.items.some((i) => i.id === asset.id)
            ? { ...list, items: [asset, ...list.items].slice(0, list.pageSize), totalCount: list.totalCount + 1 }
            : list);
    }
    void queryClient.invalidateQueries({ queryKey: keys.social.assets.lists });
}
