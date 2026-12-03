import { useSyncExternalStore } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { addUploads, cancelUpload, dismissUpload, retryUpload, subscribeUploads, uploadRows, type Accepts } from "./uploads";

/** The library's upload list, and what can be done with it. The list outlives this component. */
export function useUploads() {
    const queryClient = useQueryClient();
    const rows = useSyncExternalStore(subscribeUploads, uploadRows);
    return {
        rows,
        add: (files: File[], accepts: Accepts) => addUploads(queryClient, files, accepts),
        cancel: cancelUpload,
        retry: retryUpload,
        dismiss: dismissUpload,
    };
}
