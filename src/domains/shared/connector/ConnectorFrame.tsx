import type { ReactNode } from "react";
import { useAppName } from "@/shared/brand";
import Logo from "@/shared/components/Identity/Logo";

/** A page someone comes to from Claude or ChatGPT to answer one question: the app's name, and the question alone. */
export default function ConnectorFrame({ children }: { children: ReactNode }) {
    const appName = useAppName();
    return (
        <div className="launcher">
            <main className="connect">
                <div className="row" style={{ gap: 10 }}>
                    <Logo size={30} />
                    <div className="logo-name" style={{ fontSize: 15 }}>{appName}</div>
                </div>
                {children}
            </main>
        </div>
    );
}
