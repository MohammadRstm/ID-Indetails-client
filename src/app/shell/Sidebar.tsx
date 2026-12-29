import { Link, useNavigate } from "react-router";
import { openContact } from "@/app/contact/contact";
import { P } from "@/app/permissions/codes";
import { accessLabel } from "@/app/permissions/permissions";
import { usePermissions } from "@/app/permissions/usePermissions";
import { AREAS, hasSeveralAreas, switchesBusiness } from "@/app/routing/areas";
import { domainHome, homePath } from "@/app/routing/home";
import { companyNav, domainNav, leadsNav, socialNav, talentNav, websiteNav, type NavItem } from "@/app/routing/routeTable";
import { fullName, useCurrentUser, useSession } from "@/app/session/useSession";
import Avatar from "@/shared/components/Identity/Avatar";
import Logo from "@/shared/components/Identity/Logo";
import Popover from "@/shared/components/Overlays/Popover";
import { tip } from "@/shared/components/Overlays/tip";
import Icon from "@/shared/icons/Icon";
import { openLogWork } from "@/domains/design/work/logWorkStore";
import { cx } from "@/shared/utils/cx";
import { contactPath } from "./contactPath";
import { myAdvancesPath, myProfilePath } from "./profilePath";
import InstallMenuItem from "@/app/pwa/InstallMenuItem";
import PushMenuItem from "@/app/pwa/PushMenuItem";
import { useCompanySettings, useNavCounts } from "./shellQueries";
import { areaBase, type ShellArea } from "./useArea";
import { useAppName } from "@/shared/brand";

/**
 * A tab's name beside its icon while the sidebar shows icons only (a laptop-sized window): on hover or keyboard focus,
 * and only when the name itself is hidden from view.
 */
function nameTip(name: string) {
    const show = (e: { currentTarget: HTMLElement }) => {
        // the name is hidden by clipping it to a pixel (client.css), so a screen reader still reads it, or by display: none
        const label = e.currentTarget.querySelector(".nav-label, .side-cta-label");
        const style = label && getComputedStyle(label);
        if (style && style.display !== "none" && style.position !== "absolute") return;
        const r = e.currentTarget.getBoundingClientRect();
        tip.show({ clientX: r.right - 4, clientY: r.top - 6 }, name);
    };
    return { onMouseEnter: show, onFocus: show, onMouseLeave: tip.hide, onBlur: tip.hide };
}

export default function Sidebar({ area }: { area: ShellArea }) {
    const appName = useAppName();
    const navigate = useNavigate();
    const permissions = usePermissions();
    const user = useCurrentUser();
    const { signOut } = useSession();
    const company = useCompanySettings();
    const domain = area.kind === "domain" ? area.domain : null;
    const counts = useNavCounts(domain, permissions);

    const base = areaBase(area);
    const items = domain ? domainNav(permissions, domain) : area.kind === "website" ? websiteNav(permissions) : area.kind === "social" ? socialNav(permissions) : area.kind === "leads" ? leadsNav(permissions) : area.kind === "talent" ? talentNav(permissions) : companyNav(permissions);
    const main = items.filter((item) => item.section !== "workspace");
    const workspace = items.filter((item) => item.section === "workspace");
    const me = { name: fullName(user), photoFileId: user.photoFileId, online: true };
    const label = accessLabel(permissions, user.position);

    // whoever logs work does it from anywhere: Design's employees there, and one who works in both businesses in either
    const canLog = (domain === "design" || (domain === "execution" && permissions.isHybrid)) && permissions.hasAll(P.WORK_ENTRY_CREATE, P.WORK_ENTRY_VIEW_OWN);
    const peopleItem = items.find((item) => item.key === "people");
    const profilePath = myProfilePath(permissions, area, user.id);
    // a hybrid employee goes straight from one business to the other
    const otherBusiness = switchesBusiness(permissions) ? (domain === "execution" ? "design" : "execution") : null;
    const settingsItem = workspace.find((item) => item.key === "settings");
    // Settings → Contact where the person has Settings, otherwise the Contact window
    const contact = () => {
        const path = contactPath(permissions, area);
        if (path) navigate(path);
        else openContact();
    };

    const countOf = (item: NavItem) => (item.count ? counts[item.count] : undefined);
    const renderItem = (item: NavItem) => {
        const count = countOf(item);
        return (
            <button
                key={item.key}
                className={cx("nav-item", area.section === item.key && "on")}
                aria-current={area.section === item.key ? "page" : undefined}
                onClick={() => { tip.hide(); navigate(`${base}/${item.path}`); }}
                {...nameTip(item.label)}
            >
                <Icon name={item.icon} />
                <span className="nav-label">{item.label}</span>
                {count != null && <span className="nav-count">{count}</span>}
            </button>
        );
    };

    return (
        <aside className="side">
            {/* the logo goes home: where the person lands after signing in */}
            <Link className="side-head" to={homePath(permissions)} aria-label="Home" title="Home" onClick={() => tip.hide()}>
                <Logo />
                <div className="logo-text">
                    <div className="logo-name">{appName}</div>
                    <div className="logo-sub">{company.data?.name ?? ""}</div>
                </div>
            </Link>

            {canLog && (
                <div className="side-cta">
                    <button className="btn btn-primary btn-block" onClick={() => { tip.hide(); openLogWork({ onSite: domain === "execution" }); }} {...nameTip("Log work")}>
                        <Icon name="plus" />
                        <span className="side-cta-label">Log work</span>
                    </button>
                </div>
            )}

            <nav className="nav">
                {main.map(renderItem)}
                {workspace.length > 0 && (
                    <div>
                        <div className="nav-sec">Workspace</div>
                        {workspace.map(renderItem)}
                    </div>
                )}
            </nav>

            {/* the start screen, where Design, Execution and the company are picked: kept at the bottom however long the list */}
            {hasSeveralAreas(permissions) && (
                <div className="side-cta side-home">
                    <button className="btn btn-primary btn-block" onClick={() => { tip.hide(); navigate("/company"); }} {...nameTip("Home")}>
                        <Icon name="home" />
                        <span className="side-cta-label">Home</span>
                    </button>
                </div>
            )}
            {otherBusiness && (
                <div className="side-cta side-home">
                    <button className="btn btn-primary btn-block" onClick={() => { tip.hide(); navigate(domainHome(permissions, otherBusiness)); }} {...nameTip(`Go to ${AREAS[otherBusiness].label}`)}>
                        <Icon name={AREAS[otherBusiness].icon} />
                        <span className="side-cta-label">Go to {AREAS[otherBusiness].label}</span>
                    </button>
                </div>
            )}

            <div className="side-foot">
                <Popover
                    align="left"
                    width={250}
                    hostClass="grow"
                    trigger={(open, toggle) => (
                        <button className="side-user" onClick={toggle} aria-expanded={open}>
                            <Avatar person={me} size={30} presence />
                            <div className="side-user-txt grow" style={{ minWidth: 0 }}>
                                <div className="side-user-name trunc">{me.name}</div>
                                <div className="side-user-role trunc">{label}</div>
                            </div>
                        </button>
                    )}
                >
                    {(close) => (
                        <div>
                            <div className="pop-head">
                                <Avatar person={me} size={34} presence />
                                <div style={{ minWidth: 0 }}>
                                    <div style={{ fontWeight: 650 }} className="trunc">{me.name}</div>
                                    <div className="muted trunc" style={{ fontSize: "11.5px" }}>{user.email}</div>
                                </div>
                            </div>
                            {profilePath && (
                                <button className="pop-item" onClick={() => { close(); navigate(profilePath); }}>
                                    <Icon name="user" />My profile
                                </button>
                            )}
                            <button className="pop-item" onClick={() => { close(); navigate(myAdvancesPath(permissions, area)); }}>
                                <Icon name="card" />Salary advances
                            </button>
                            {peopleItem && (
                                <button className="pop-item" onClick={() => { close(); navigate(`${base}/people`); }}>
                                    <Icon name="user" />Browse employees
                                </button>
                            )}
                            {settingsItem && (
                                <button className="pop-item" onClick={() => { close(); navigate(`${base}/settings`); }}>
                                    <Icon name="settings" />Settings
                                </button>
                            )}
                            <button className="pop-item" onClick={() => { close(); navigate(`${base}/help`); }}>
                                <Icon name="help" />Help
                            </button>
                            <button className="pop-item" onClick={() => { close(); contact(); }}>
                                <Icon name="mail" />Contact the developer
                            </button>
                            <PushMenuItem close={close} />
                            <InstallMenuItem close={close} />
                            <div className="pop-sep" />
                            <button className="pop-item" onClick={() => { close(); signOut(); }}>
                                <Icon name="logout" />Sign out
                            </button>
                        </div>
                    )}
                </Popover>
            </div>
        </aside>
    );
}
