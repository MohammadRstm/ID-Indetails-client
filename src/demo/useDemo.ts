import { useQuery } from "@tanstack/react-query";
import { anonymous } from "@/api/http";
import { ApiError } from "@/api/errors";

/*
 * Whether this is the public demo server (the API's docs/demo.md). The demo API answers GET /api/demo; everywhere else the
 * address doesn't exist, so a 404 means "not the demo". Asked once per visit, signed in or not.
 */
export function useDemo(): boolean {
    const { data } = useQuery({
        queryKey: ["demo"],
        queryFn: async () => {
            try {
                return (await anonymous<{ enabled: boolean }>("get", "/demo")).enabled;
            } catch (error) {
                if (error instanceof ApiError && error.status === 404) return false;
                throw error;
            }
        },
        staleTime: Infinity,
        retry: false,
    });
    return data === true;
}
