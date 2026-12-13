import type { ReactNode } from "react";
import DemoAccessPage from "./DemoAccessPage";
import { useDemoStatus } from "./useDemo";

/**
 * The demo server only: until this browser has entered the access code, the access page stands in for the whole app (the
 * API answers nothing else). Everywhere else, and while the API is still being asked, the app shows as usual.
 */
export default function DemoGate({ children }: { children: ReactNode }) {
    const { demo, access } = useDemoStatus();
    return demo && !access ? <DemoAccessPage /> : <>{children}</>;
}
