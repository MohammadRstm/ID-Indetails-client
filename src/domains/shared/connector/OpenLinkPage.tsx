import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router";
import BootScreen from "@/app/pages/BootScreen";
import NotFound from "@/app/pages/NotFound";
import { usePermissions } from "@/app/permissions/usePermissions";
import { openLogWork } from "@/domains/design/work/logWorkStore";
import { targetOf } from "./openLink";

/** Where a link from Claude or ChatGPT lands: it opens the page it is for in place of this one, so Back leaves it. */
export default function OpenLinkPage() {
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const target = targetOf(params, usePermissions());
    const opened = useRef(false);

    useEffect(() => {
        if (!target || opened.current) return;
        opened.current = true;
        navigate(target.path, { replace: true });
        if (target.logWork) openLogWork(target.logWork);
    }, [target, navigate]);

    return target ? <BootScreen /> : <NotFound />;
}
