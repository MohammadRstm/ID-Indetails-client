import { useState } from "react";
import { useNavigate } from "react-router";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import type { Schemas } from "@/api/types";
import { P } from "@/app/permissions/codes";
import type { Domain } from "@/app/permissions/permissions";
import { usePermissions } from "@/app/permissions/usePermissions";
import { canOpen } from "@/app/routing/routeTable";
import { useCompanySettings } from "@/app/shell/shellQueries";
import { StatusBadge } from "@/shared/components/Data/Pills";
import AmountField from "@/shared/components/Forms/AmountField";
import { FieldError } from "@/shared/components/Forms/Field";
import { Segmented } from "@/shared/components/Forms/Filters";
import Select from "@/shared/components/Forms/Select";
import Avatar from "@/shared/components/Identity/Avatar";
import Modal from "@/shared/components/Overlays/Modal";
import { DOMAIN_LABEL, worksIn } from "@/shared/format/labels";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { isEmail } from "@/shared/utils/email";
import { hasFixedSalary, suggestedOvertimeRate } from "../../design/pay/payRules";
import { useOvertimeHours } from "../settings/settingsApi";
import { useInvite, useTeams } from "../../design/people/peopleWorkApi";
import FilledNote from "@/domains/shared/proton/FilledNote";
import { fillEmpty, useProtonForm } from "@/domains/shared/proton/formFill";
import { useAppName } from "@/shared/brand";

type Role = "employee" | "admin" | "super_admin";
/** A business, or a service (the website, social media, talent), whose staff are admins only. */
type Joins = Domain | "website" | "social" | "talent";
const ACCESS: Record<Role, { label: string; sub: string }> = {
    employee: { label: "Employee", sub: "Their own projects and work" },
    admin: { label: "Admin", sub: "Everything inside one domain" },
    super_admin: { label: "Super admin", sub: "Both domains and the company view" },
};
const POSITION: Record<Joins, string> = { design: "Interior Architect", execution: "Site Engineer", website: "Web Editor", social: "Social Media Manager", talent: "Recruiter" };

/** "amara" from "amara@studio.com", for the avatar until they give their name. */
const nameFromEmail = (email: string) => email.split("@")[0].replace(/[._-]+/g, " ").trim() || "New Person";

/**
 * Add employee (the prototype's P.AddEmployee): they get an invitation and appear in the employee list
 * straight away. They give their own name when they accept.
 */
export default function InviteModal({ domain: fixed, initialRole = "employee", onClose }: {
    /** The business they join, or a service; null from the company area, where it is chosen here. */
    domain: Joins | null;
    initialRole?: Role;
    onClose: () => void;
}) {
    const appName = useAppName();
    const navigate = useNavigate();
    const overtimeHours = useOvertimeHours();
    const permissions = usePermissions();
    const company = useCompanySettings().data;
    const invite = useInvite();
    const errors = useFormErrors();
    const [chosen, setChosen] = useState<Joins>("design");
    const domain = fixed ?? chosen;
    const service = domain === "website" || domain === "social" || domain === "talent";
    const teams = useTeams(domain, !service).data ?? [];
    const design = domain === "design";
    // a service's staff are admins only
    const roles: Role[] = service ? ["admin"] : ["employee", "admin", ...(permissions.has(P.EMPLOYEE_INVITE_SUPER_ADMIN) ? ["super_admin" as const] : [])];
    const [email, setEmail] = useState("");
    const [position, setPosition] = useState("");
    const [teamId, setTeamId] = useState("");
    // address, position and department only: never the role or the pay
    const proton = useProtonForm("invite", null, (fill) => {
        const v = fill.invite;
        const done: string[] = [];
        if (!v) return done;
        fillEmpty(email, v.email, setEmail, "email", done);
        fillEmpty(position, v.position, setPosition, "position", done);
        fillEmpty(teamId, v.teamId == null ? null : String(v.teamId), setTeamId, "team", done);
        return done;
    });
    const [role, setRole] = useState<Role>(fixed === "website" || fixed === "social" || fixed === "talent" ? "admin" : initialRole);
    const [amount, setAmount] = useState(0);
    // a salary's overtime rate follows the salary until it is typed over
    const [typedOvertime, setTypedOvertime] = useState<number | null>(null);
    const [currency, setCurrency] = useState(company?.defaultCurrency ?? "USD");
    const [alsoExecution, setAlsoExecution] = useState(false);
    const [sent, setSent] = useState<Schemas["InvitationResponse"] | null>(null);
    // admins and super admins are paid a fixed monthly salary, which their invitation must carry
    const fixedSalary = hasFixedSalary(role);
    // site staff log no hours, so they earn no overtime either
    const siteStaff = !fixedSalary && domain === "execution";
    // only a Design employee can also work in Execution, and only someone who sees both businesses can say so
    const canBeHybrid = design && role === "employee" && permissions.canSeeDomain("design") && permissions.canSeeDomain("execution");
    const isHybrid = canBeHybrid && alsoExecution;
    const setsPay = permissions.has(P.EMPLOYEE_PAY_MANAGE);
    // only a Design employee earns overtime at a rate of its own; the API gives everyone else its suggestion
    const setsOvertime = setsPay && !fixedSalary && !siteStaff;
    const overtimeRate = typedOvertime ?? suggestedOvertimeRate(amount, overtimeHours);
    const emailError = !email.trim() ? "Enter their work email." : !isEmail(email) && "Enter an email like name@company.com.";
    const payError = setsPay && !(amount > 0) && "Enter their monthly salary.";
    const overtimeError = setsOvertime && amount > 0
        && (!(overtimeRate > 0) ? "Enter their overtime rate." : overtimeRate > amount && "The overtime rate can't be more than the salary.");
    const team = teams.find((t) => String(t.id) === teamId);
    // a Design employee's hours are counted in their department, and a Design admin looks after one: both always have one
    const needsDepartment = design && (role === "employee" || role === "admin");
    const departmentError = needsDepartment && !teamId && "Choose the department they work in.";

    function choose(next: Joins) {
        // another business: its own departments
        setChosen(next);
        setTeamId("");
        if (next === "website" || next === "social" || next === "talent") setRole("admin");
    }

    function send() {
        if (invite.isPending) return;
        if (emailError || payError || overtimeError || departmentError) return errors.tried();
        invite.mutate({
            email: email.trim(), role, domainCode: role === "super_admin" ? null : domain, teamId: teamId ? +teamId : null,
            position: position.trim() || null, ...(isHybrid ? { isHybrid } : {}),
            pay: setsPay ? { amount, currency, ...(setsOvertime ? { overtimeRate } : {}) } : null,
        }, { onSuccess: setSent });
    }

    if (sent) {
        const profile = design && canOpen(permissions, "design", `people/${sent.userId}`);
        return (
            <Modal title="Invitation sent" onClose={onClose}
                foot={
                    <>
                        <div className="grow" />
                        {profile && <button className="btn" onClick={() => { onClose(); navigate(`/design/people/${sent.userId}`); }}>Open profile</button>}
                        <button className="btn btn-primary" onClick={onClose}>Done</button>
                    </>
                }>
                <div className="row" style={{ gap: 12, marginBottom: 14 }}>
                    <Avatar person={{ name: nameFromEmail(sent.email) }} size={44} />
                    <div>
                        <div style={{ fontWeight: 650, fontSize: 14 }}>{sent.email}</div>
                        <div className="muted">{[position.trim(), team?.name, isHybrid && worksIn(domain, isHybrid)].filter(Boolean).join(" · ") || ACCESS[role].label}</div>
                    </div>
                    <div className="grow" />
                    <StatusBadge status="invited" />
                </div>
                <div className="panel" style={{ background: "var(--surface-2)" }}>
                    <div className="panel-body">
                        <div className="muted" style={{ fontSize: 11 }}>To: {sent.email}</div>
                        <div style={{ fontWeight: 650, marginTop: 6 }}>You have been invited to {appName}</div>
                        <p className="sec mt-s" style={{ fontSize: "12.5px" }}>
                            You were added to {company?.name ?? "the company"}. Accept the invitation, set your name and password, and you can {domain === "website" ? "look after the company website" : domain === "social" ? "look after the company's social media" : domain === "talent" ? "look after the company's job openings" : "see the projects you work on"}.
                        </p>
                    </div>
                </div>
                <p className="hint mt">They appear in the employee list as <b>Invited</b> until they accept.{role === "employee" && " They cannot log work before that."}</p>
            </Modal>
        );
    }

    return (
        <Modal surfaceId={fixed === "website" ? "invite_website_staff" : "invite_person"} title={fixed === "website" || fixed === "social" || fixed === "talent" ? "Add staff" : fixed ? "Add employee" : "Add person"}
            sub={`They get an invitation and appear in the ${fixed === "website" || fixed === "social" || fixed === "talent" ? "staff" : fixed ? "employee" : "people"} list straight away.`} onClose={onClose}
            foot={
                <>
                    <div className="grow">{invite.error ? <span className="err"><Icon name="alert" /><ErrorMessage error={invite.error} /></span> : null}</div>
                    <button className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary" disabled={invite.isPending} onClick={send}>{invite.isPending ? "Sending…" : "Send invitation"}</button>
                </>
            }>
            <div {...proton.guard}>
                <FilledNote fields={proton.filled} />
                <div className="row" style={{ gap: 14, alignItems: "flex-start" }}>
                    <div style={{ textAlign: "center", width: 92, flex: "none" }}>
                        <Avatar person={{ name: email ? nameFromEmail(email) : "New Person" }} size={72} />
                        <div className="hint mt-s">They set their name when they accept, and can upload a photo later.</div>
                    </div>
                    <div className="grow stack">
                        <div className="field">
                            <label className="label required" htmlFor="ae-email">Work email</label>
                            <input id="ae-email" className="input" type="email" autoFocus placeholder="name@company.com" value={email}
                                onChange={(e) => setEmail(e.target.value)} onBlur={errors.touch("email")} />
                            <FieldError message={errors.show("email", emailError)} />
                        </div>
                        <div className={service ? "" : "grid g-2"}>
                            <div className="field">
                                <label className="label" htmlFor="ae-pos">Position</label>
                                <input id="ae-pos" className="input" placeholder={`Optional - e.g. ${POSITION[domain]}`} value={position} onChange={(e) => setPosition(e.target.value)} />
                            </div>
                            {!service && (
                                <div className="field">
                                    <label className={cx("label", needsDepartment && "required")} htmlFor="ae-team">Department</label>
                                    <Select id="ae-team" value={teamId} onChange={setTeamId}
                                        options={[{ value: "", label: needsDepartment ? "Choose a department" : "No department" }, ...teams.map((t) => ({ value: String(t.id), label: t.name }))]} />
                                    <FieldError message={errors.show("team", departmentError)} />
                                </div>
                            )}
                        </div>
                        {setsPay && (
                            <div className="field">
                                <div className="spread" style={{ alignItems: "center" }}>
                                    <label className="label required" htmlFor="ae-rate" style={{ margin: 0 }}>Monthly salary</label>
                                    {fixedSalary && <span className="badge">Fixed salary</span>}
                                </div>
                                <div className="grid g-2 mt-s">
                                    <div className="field">
                                        <AmountField id="ae-rate" value={amount} currency={currency} onChange={setAmount} onCurrency={setCurrency} onBlur={errors.touch("pay")} />
                                        {errors.show("pay", payError) ? <FieldError message={errors.show("pay", payError)} />
                                            : <div className="hint">{fixedSalary ? "The same every month: admins log no hours, so no overtime. Never shown to them." : "An hour of it is the salary ÷ the month's paid hours. Never shown to the employee."}</div>}
                                    </div>
                                    {setsOvertime && (
                                        <div className="field">
                                            <label className="label required" htmlFor="ae-overtime" style={{ margin: 0 }}>Overtime rate</label>
                                            <AmountField id="ae-overtime" value={overtimeRate} currency={currency} currencies={false} onChange={setTypedOvertime} onBlur={errors.touch("overtime")} />
                                            {errors.show("overtime", overtimeError) ? <FieldError message={errors.show("overtime", overtimeError)} />
                                                : <div className="hint">An hour of overtime, × the company's overtime multiplier. Suggested: the salary ÷ {overtimeHours} h.</div>}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                        <div className="field">
                            <label className="label required">Access</label>
                            <Segmented value={role} onChange={setRole} aria-label="Access" options={roles.map((r) => ({ value: r, label: ACCESS[r].label }))} />
                            <div className="hint">{service ? `${DOMAIN_LABEL[domain]}'s staff are admins: they look after ${domain === "website" ? "the website" : domain === "talent" ? "the job openings" : "social media"} and nothing else.` : ACCESS[role].sub}</div>
                        </div>
                        {role !== "super_admin" && (fixed ? (
                            <div className="field">
                                <label className="label">Domain</label>
                                <div className="row" style={{ gap: 8, paddingTop: 2 }}>
                                    <span className="badge">{DOMAIN_LABEL[domain]}</span>
                                    <span className="hint">{service ? `They reach the ${DOMAIN_LABEL[domain]} area only.` : "They join the business you are managing. Only a super admin can move someone between businesses."}</span>
                                </div>
                            </div>
                        ) : (
                            <div className="field">
                                <label className="label required">Where they join</label>
                                <Segmented value={domain} onChange={choose} aria-label="Where they join"
                                    options={(["design", "execution", ...(permissions.hasWebsiteArea ? ["website" as const] : []), ...(permissions.hasSocialArea ? ["social" as const] : []), ...(permissions.hasTalentArea ? ["talent" as const] : [])] as Joins[]).map((d) => ({ value: d, label: DOMAIN_LABEL[d] }))} />
                            </div>
                        ))}
                        {canBeHybrid && (
                            <label className="scope-check">
                                <input type="checkbox" checked={alsoExecution} onChange={(e) => setAlsoExecution(e.target.checked)} />
                                <span>
                                    <b>Also works in Execution</b>
                                    <span className="muted"> - they can be put on sites too. Their department, pay and hours stay Design's.</span>
                                </span>
                            </label>
                        )}
                    </div>
                </div>
            </div>
        </Modal>
    );
}
