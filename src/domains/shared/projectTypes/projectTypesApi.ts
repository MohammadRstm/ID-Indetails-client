import { useQuery } from "@tanstack/react-query";
import { http } from "@/api/http";
import { keys } from "@/api/keys";
import type { Schemas } from "@/api/types";

export type ProjectType = Schemas["ProjectTypeResponse"];
export type ProjectTypeRef = Schemas["ProjectTypeRefResponse"];

/**
 * The company's project types in their order (Villa, Apartment building…), for the project form's select. The archived
 * ones are only listed for whoever manages the company's settings and asks for them, to restore.
 */
export function useProjectTypes(includeArchived = false, enabled = true) {
    return useQuery({
        queryKey: keys.projectTypes.list(includeArchived),
        queryFn: async () => (await http.get<ProjectType[]>("/project-types", { params: includeArchived ? { includeArchived: true } : undefined })).data,
        enabled,
    });
}

/** A project's area in m², with commas and up to two decimals: "1,250.5 m²". */
export const fmtArea = (m2: number) => `${m2.toLocaleString("en-US", { maximumFractionDigits: 2 })} m²`;
