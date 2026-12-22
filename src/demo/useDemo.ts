import { useQuery } from "@tanstack/react-query";
import { anonymous } from "@/api/http";
import { ApiError } from "@/api/errors";

/*
 * Whether this is the public demo server (the API's docs/demo.md), and whether this browser has entered its access code.
 * The demo API answers GET /api/demo; everywhere else the address doesn't exist, so a 404 means "not the demo". Asked
 * once per visit, signed in or not, and again once the code has been entered.
 */

export const DEMO_KEY = ["demo"] as const;

export type DemoStatus = { demo: boolean; access: boolean };

export function useDemoStatus(): DemoStatus {
    const { data } = useQuery({
        queryKey: DEMO_KEY,
        queryFn: async (): Promise<DemoStatus> => {
            try {
                const status = await anonymous<{ enabled: boolean; access: boolean }>("get", "/demo");
                return { demo: status.enabled, access: status.access };
            } catch (error) {
                if (error instanceof ApiError && error.status === 404) return { demo: false, access: false };
                throw error;
            }
        },
        staleTime: Infinity,
        retry: false,
    });
    return data ?? { demo: false, access: false };
}

export const useDemo = (): boolean => useDemoStatus().demo;
