import Icon from "@/shared/icons/Icon";
import { installApp, useInstallWay } from "./install";
import { useAppName } from "@/shared/brand";

/** "Install <the app's name>" in an account menu, while this browser can install the app. */
export default function InstallMenuItem({ close }: { close: () => void }) {
    const appName = useAppName();
    const way = useInstallWay();
    if (!way) return null;
    return (
        <button className="pop-item" onClick={() => { close(); installApp(); }}>
            <Icon name="download" />Install {appName}
        </button>
    );
}
