import { useRef, useState } from "react";
import FilledNote from "@/domains/shared/proton/FilledNote";
import { fillChange, useProtonForm } from "@/domains/shared/proton/formFill";
import { errorMessage, toApiError } from "@/api/errors";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { toast } from "@/shared/components/Feedback/toast";
import AmountField from "@/shared/components/Forms/AmountField";
import DateInput from "@/shared/components/Forms/DateInput";
import { FieldError } from "@/shared/components/Forms/Field";
import PhoneField from "@/shared/components/Forms/PhoneField";
import PhotoPositioner from "@/shared/components/Forms/PhotoPositioner";
import Select from "@/shared/components/Forms/Select";
import Avatar from "@/shared/components/Identity/Avatar";
import Modal from "@/shared/components/Overlays/Modal";
import { companyToday, fmtDateY } from "@/shared/format/time";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";
import { isEmail } from "@/shared/utils/email";
import type { Schemas } from "@/api/types";
import { CURRENCY_WARNING, currentPay, hasFixedSalary, paidMonthlyOnly, suggestedOvertimeRate } from "../pay/payRules";
import { useOvertimeHours } from "@/domains/shared/settings/settingsApi";
import { uploadFile } from "../work/workApi";
import FormFailure from "@/domains/shared/projects/FormFailure";
import PayPreview from "./PayPreview";
import { useChangeEmail, useChangeMyEmail, useChangePay, usePayHistory, usePreviewPay, useSetPhoto, useTeams, useUpdateEmployee, useUpdateMyProfile } from "./peopleWorkApi";

export type ProfilePerson = {
    id: number;
    firstName: string | null;
    lastName: string | null;
    email: string;
    phone: string | null;
    photoFileId: number | null;
    position: string | null;
    team: { id: number; name: string } | null;
    domain: string | null;
    /** A Design employee who also works in Execution. */
    isHybrid?: boolean;
    /** A super admin's pay is always a monthly salary. */
    role?: string;
    status?: string;
};

/**
 * Editing a profile (the prototype's P.EditProfile): anyone their own name, phone and photo; with
 * employee:manage someone's position and team too, and with employee:pay_manage their pay from a day on: Save first
 * shows what the pay change does (the API's preview), and saves on the second press.
 * A super admin also changes sign-in addresses: someone's, or their own with their password.
 */
export default function EditProfileModal({ person, self, onClose }: { person: ProfilePerson; self: boolean; onClose: () => void }) {
    const permissions = usePermissions();
    const today = companyToday();
    const overtimeHours = useOvertimeHours();
    const manages = !self && permissions.has(P.EMPLOYEE_MANAGE);
    const pays = !self && permissions.has(P.EMPLOYEE_PAY_MANAGE);
    // name, phone and photo: one's own, or someone else's with employee:manage
    const editsDetails = self || manages;
    const teams = useTeams(person.domain ?? "", manages && !!person.domain).data ?? [];
    const history = usePayHistory(person.id, pays);
    const terms = currentPay(history.data, today);
    const updateMine = useUpdateMyProfile();
    const updateEmployee = useUpdateEmployee(person.id);
    const setPhoto = useSetPhoto(self ? "me" : person.id);
    const changePay = useChangePay(person.id);
    const previewPay = usePreviewPay(person.id);
    const changeEmail = useChangeEmail(person.id);
    const changeMyEmail = useChangeMyEmail();
    const emailCall = self ? changeMyEmail : changeEmail;
    const fileRef = useRef<HTMLInputElement>(null);
    // a photo just picked, being placed by hand before it goes up
    const [placing, setPlacing] = useState<File | null>(null);

    const [name, setName] = useState(`${person.firstName ?? ""} ${person.lastName ?? ""}`.trim());
    const [phone, setPhone] = useState(person.phone ?? "");
    // Proton fills one's own name and phone only (another person's window has its own id, which no fill names)
    const proton = useProtonForm("profile", self ? null : person.id, (fill) => {
        const v = fill.profile;
        const done: string[] = [];
        if (!v || !self) return done;
        const first = v.firstName ?? person.firstName ?? "";
        const last = v.lastName ?? person.lastName ?? "";
        if (v.firstName != null || v.lastName != null) fillChange(name, `${first} ${last}`.trim(), setName, "name", done);
        fillChange(phone, v.phone, setPhone, "phone", done);
        return done;
    });
    const [photo, setPhotoId] = useState<number | null>(person.photoFileId);
    const [uploading, setUploading] = useState(false);
    const [position, setPosition] = useState(person.position ?? "");
    const [teamId, setTeamId] = useState(person.team ? String(person.team.id) : "");
    // a super admin's address also needs employee:invite_super_admin, as the API has it
    // support staff have no account, so no sign-in address to change (the stored one is a hidden placeholder)
    const mayChangeEmail = person.role !== "staff" && permissions.has(P.EMPLOYEE_CHANGE_EMAIL) && (person.role !== "super_admin" || permissions.has(P.EMPLOYEE_INVITE_SUPER_ADMIN));
    const changesEmail = mayChangeEmail && person.status !== "deactivated";
    const [email, setEmail] = useState(person.email);
    const [password, setPassword] = useState("");
    const emailChanged = changesEmail && email.trim().toLowerCase() !== person.email.toLowerCase();
    // pay, once its history has loaded; a salary's overtime rate follows the salary (null) until it is typed over
    const [pay, setPay] = useState<{ amount: number; currency: string; overtimeRate: number | null } | null>(null);
    const [from, setFrom] = useState(today);
    // admins and super admins are paid a fixed monthly salary
    const salaried = hasFixedSalary(person.role ?? "employee");
    // site staff log no hours either, so they earn no overtime
    const monthlyOnly = paidMonthlyOnly(person.role ?? "employee", person.domain);
    if (pays && pay == null && history.data) {
        // a rate an admin set by hand stays until it is changed
        const typed = terms && terms.overtimeRate !== suggestedOvertimeRate(terms.amount, overtimeHours) ? terms.overtimeRate : null;
        setPay({ amount: terms?.amount ?? 0, currency: terms?.currency ?? "USD", overtimeRate: typed });
    }
    // only a Design employee earns overtime at a rate of its own; the API gives everyone else its suggestion
    const setsOvertime = !!pay && !monthlyOnly;
    const overtimeRate = pay ? pay.overtimeRate ?? suggestedOvertimeRate(pay.amount, overtimeHours) : 0;
    // someone with no pay yet (an invited admin) keeps none until an amount is typed
    const payChanged = !!pay && (terms
        ? pay.currency !== terms.currency || Math.abs(pay.amount - terms.amount) > 0.004
            || (setsOvertime && Math.abs(overtimeRate - terms.overtimeRate) > 0.004)
        : pay.amount > 0);
    const currencyChanged = !!pay && !!terms && pay.currency !== terms.currency;
    const payBody: Schemas["ChangePayRequest"] | null = pay && payChanged
        ? { amount: pay.amount, currency: pay.currency, ...(setsOvertime ? { overtimeRate } : {}), effectiveFrom: from }
        : null;
    // what the pay change does, as the API previews it; it only holds while the change is the one previewed
    const [preview, setPreview] = useState<{ key: string; data: Schemas["PayPreviewResponse"] } | null>(null);
    const previewKey = JSON.stringify(payBody);
    const shown = preview?.key === previewKey ? preview.data : null;
    const errors = useFormErrors();
    const nameError = editsDetails && !name.trim() && "Enter the full name.";
    const positionError = manages && !position.trim() && "Enter their position.";
    const payError = payChanged && !((pay?.amount ?? 0) > 0) && "Enter the new pay.";
    const overtimeError = payChanged && setsOvertime
        && (!(overtimeRate > 0) ? "Enter the overtime rate." : overtimeRate > (pay?.amount ?? 0) && "The overtime rate can't be more than the salary.");
    const fromError = payChanged && currencyChanged && !from.endsWith("-01") && "A change of currency starts on the 1st of a month.";
    const emailError = emailChanged && !isEmail(email) && "Enter an email like name@company.com.";
    const passwordError = self && emailChanged && !password && "Enter your password to change your sign-in address.";
    // a Design employee's hours are counted in their department, and a Design admin looks after one: both always have one
    const needsDepartment = manages && person.domain === "design" && (person.role === "employee" || person.role === "admin");
    const departmentError = needsDepartment && !teamId && "Choose the department they work in.";
    // what the API says about the address or the password is shown next to that field
    const refused = emailCall.error ? toApiError(emailCall.error) : null;
    const refusedEmail = refused && (refused.fieldErrors.email ?? (refused.status === 409 || refused.code === "email_unchanged" ? refused.message : undefined));
    const refusedPassword = refused?.fieldErrors.currentPassword;
    const busy = updateMine.isPending || updateEmployee.isPending || setPhoto.isPending || changePay.isPending || previewPay.isPending || emailCall.isPending || uploading;
    const error = (refusedEmail || refusedPassword ? null : emailCall.error) ?? updateMine.error ?? updateEmployee.error ?? setPhoto.error ?? previewPay.error ?? changePay.error;

    async function pick(f: File) {
        setUploading(true);
        try {
            setPhotoId((await uploadFile(f, { maxEdge: 480 })).id);
        } catch (e) {
            toast({ text: "The photo wasn't uploaded", sub: errorMessage(e), icon: "alert" });
        } finally {
            setUploading(false);
        }
    }

    async function save() {
        if (busy) return;
        if (nameError || positionError || payError || overtimeError || fromError || emailError || passwordError || departmentError) return errors.tried();
        // a pay change shows what it does first; the second press saves
        if (payBody && !shown) {
            try {
                setPreview({ key: previewKey, data: await previewPay.mutateAsync(payBody) });
            } catch {
                // the error is shown next to the buttons
            }
            return;
        }
        const [firstName, ...rest] = name.trim().split(/\s+/);
        const lastName = rest.join(" ");
        const newEmail = email.trim().toLowerCase();
        try {
            if (emailChanged) {
                if (self) await changeMyEmail.mutateAsync({ email: newEmail, currentPassword: password });
                else await changeEmail.mutateAsync({ email: newEmail });
            }
            if (self) await updateMine.mutateAsync({ firstName, lastName, phone: phone.trim() || null });
            // someone who may only change pay (employee:pay_manage) doesn't send the rest, which needs employee:manage
            else if (manages) await updateEmployee.mutateAsync({ firstName, lastName, phone: phone.trim() || null, position: position.trim(), teamId: teamId ? +teamId : null });
            if (editsDetails && photo !== person.photoFileId) await setPhoto.mutateAsync(photo);
            if (payBody) await changePay.mutateAsync(payBody);
            const emailNote = !emailChanged ? null
                : self ? `You now sign in with ${newEmail} - your other devices were signed out`
                    : person.status === "invited" ? `Their invitation was sent again, to ${newEmail}`
                        : `They now sign in with ${newEmail} - their sessions ended, and both addresses were emailed`;
            const payNote = payBody ? `New pay applies from ${fmtDateY(from)}${shown?.replaces.length ? ", replacing the pay set from then" : ""}` : null;
            toast({ text: "Profile updated", icon: "checkCircle", sub: [emailNote, payNote].filter(Boolean).join(". ") || undefined });
            onClose();
        } catch {
            // the error is shown next to the buttons
        }
    }

    const first = (person.firstName ?? name).split(" ")[0];
    return (
        <Modal title={self ? "Edit your profile" : `Edit ${first}'s profile`} onClose={onClose}
            foot={
                <>
                    <div className="grow muted">
                        {error ? <FormFailure error={error} onForced={onClose} />
                            : shown ? "Nothing is saved until you press Save."
                                : self ? "Position, department and pay are set by your admin." : "Changes are recorded; a pay change replaces any pay set from its day on."}
                    </div>
                    {shown ? <button className="btn" onClick={() => setPreview(null)}>Back</button> : <button className="btn" onClick={onClose}>Cancel</button>}
                    <button className="btn btn-primary" disabled={busy} onClick={save}><Icon name="check" />{payBody && !shown ? "Review the pay change" : "Save"}</button>
                </>
            }>
            {shown ? <PayPreview preview={shown} currencyChanged={currencyChanged} /> : (<>
            <FilledNote fields={proton.filled} />
            <div className="row" style={{ gap: 14, alignItems: "flex-start" }} {...proton.guard}>
                <div style={{ textAlign: "center", width: 96, flex: "none" }}>
                    <Avatar person={{ name: name || person.email, photoFileId: photo }} size={72} />
                    {editsDetails && (
                        <div className="stack mt-s" style={{ gap: 4 }}>
                            <button type="button" className="btn btn-sm btn-quiet" disabled={uploading} onClick={() => fileRef.current?.click()}><Icon name="attach" />{uploading ? "Uploading…" : "Photo"}</button>
                            {photo != null && <button type="button" className="btn btn-sm btn-quiet" onClick={() => setPhotoId(null)}>Remove</button>}
                        </div>
                    )}
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f) setPlacing(f);
                    }} />
                </div>
                <div className="grow stack">
                    {editsDetails ? (
                        <div className="grid g-2">
                            <div className="field">
                                <label className="label required" htmlFor="ep-name">Full name</label>
                                <input id="ep-name" className="input" value={name} onChange={(e) => setName(e.target.value)} onBlur={errors.touch("name")} />
                                <FieldError message={errors.show("name", nameError)} />
                            </div>
                            <div className="field">
                                <label className="label" htmlFor="ep-phone">Phone</label>
                                <PhoneField id="ep-phone" placeholder="Optional - 3 555 142" value={phone} onChange={setPhone} />
                            </div>
                        </div>
                    ) : (
                        <div>
                            <div style={{ fontWeight: 600 }}>{name || person.email}</div>
                            <div className="muted" style={{ fontSize: 12 }}>{person.phone || "No phone"} · their details need the permission to edit profiles</div>
                        </div>
                    )}
                    {person.role !== "staff" && <div className="field">
                        <label className={cx("label", changesEmail && "required")} htmlFor="ep-email">Work email</label>
                        <input id="ep-email" className="input" type="email" value={email} readOnly={!changesEmail} onBlur={errors.touch("email")}
                            onChange={(e) => { setEmail(e.target.value); emailCall.reset(); }} />
                        <FieldError message={refusedEmail || errors.show("email", emailError)} />
                        <div className="hint">
                            {!changesEmail ? `${self ? "Your" : "Their"} sign-in address${mayChangeEmail ? " - reactivate them to change it." : " - changing it needs the permission to change sign-in addresses."}`
                                : self ? "Your sign-in address. Changing it signs you out on your other devices, and both addresses are emailed."
                                    : person.status === "invited" ? "Their invitation goes again to a new address; the link sent to this one stops working."
                                        : "Their sign-in address. Changing it signs them out everywhere, and both addresses are emailed."}
                        </div>
                    </div>}
                    {self && emailChanged && (
                        <div className="field">
                            <label className="label required" htmlFor="ep-password">Your password</label>
                            <input id="ep-password" className="input" type="password" autoComplete="current-password" value={password} onBlur={errors.touch("password")}
                                onChange={(e) => { setPassword(e.target.value); emailCall.reset(); }} />
                            <FieldError message={refusedPassword || errors.show("password", passwordError)} />
                            <div className="hint">To confirm it's you before your sign-in address changes.</div>
                        </div>
                    )}
                    {manages ? (
                        <div className="grid g-2">
                            <div className="field">
                                <label className="label required" htmlFor="ep-pos">Position</label>
                                <input id="ep-pos" className="input" value={position} onChange={(e) => setPosition(e.target.value)} onBlur={errors.touch("position")} />
                                <FieldError message={errors.show("position", positionError)} />
                            </div>
                            <div className="field">
                                <label className={cx("label", needsDepartment && "required")} htmlFor="ep-team">Department</label>
                                <Select id="ep-team" value={teamId} onChange={setTeamId}
                                    options={[{ value: "", label: needsDepartment ? "Choose a department" : "No department" }, ...teams.map((t) => ({ value: String(t.id), label: t.name }))]} />
                                <FieldError message={errors.show("team", departmentError)} />
                                <div className="hint">Also moves them to that department's group chat.</div>
                            </div>
                        </div>
                    ) : self && (
                        <div className="panel" style={{ background: "var(--surface-2)" }}><div className="panel-body">
                            <div className="muted" style={{ fontSize: "12.5px" }}>{[person.position, person.team?.name].filter(Boolean).join(" · ") || "No position set"}</div>
                        </div></div>
                    )}
                    {pays && pay && (
                        <div className="field">
                            <div className="spread" style={{ alignItems: "center" }}>
                                <label className="label" htmlFor="ep-pay" style={{ margin: 0 }}>Monthly salary</label>
                                {salaried && <span className="badge">Fixed salary</span>}
                            </div>
                            <div className="grid g-2 mt-s">
                                <div className="field">
                                    <AmountField id="ep-pay" value={pay.amount} currency={pay.currency} onChange={(amount) => setPay({ ...pay, amount })} onCurrency={(currency) => setPay({ ...pay, currency })} onBlur={errors.touch("pay")} />
                                    <FieldError message={errors.show("pay", payError)} />
                                    <div className="hint">
                                        {salaried ? "Admins and super admins are paid a fixed monthly salary: they log no hours, so no overtime."
                                            : monthlyOnly ? "Site staff log no hours, so no overtime." : "An hour of it is the salary ÷ the month's paid hours."}
                                    </div>
                                </div>
                                <div className="field">
                                    <label className="label required" htmlFor="ep-from">From when</label>
                                    <DateInput id="ep-from" className="input mono" value={from} max={today} disabled={!payChanged} onChange={(v) => { if (v) setFrom(v); }} />
                                    {errors.show("from", fromError) ? <FieldError message={errors.show("from", fromError)} />
                                        : <div className="hint">{!payChanged ? "Change the pay to pick a day."
                                            : currencyChanged ? "A change of currency starts on the 1st of a month."
                                                : "Today or any earlier day. It replaces any pay set from this day on; earlier days keep theirs."}</div>}
                                </div>
                            </div>
                            {currencyChanged && <div className="banner hold mt-s"><Icon name="alert" /><div>{CURRENCY_WARNING}</div></div>}
                            {setsOvertime && (
                                <div className="grid g-2 mt-s">
                                    <div className="field">
                                        <label className="label" htmlFor="ep-overtime">Overtime rate</label>
                                        <AmountField id="ep-overtime" value={overtimeRate} currency={pay.currency} currencies={false}
                                            onChange={(rate) => setPay({ ...pay, overtimeRate: rate })} onBlur={errors.touch("overtime")} />
                                        {errors.show("overtime", overtimeError) ? <FieldError message={errors.show("overtime", overtimeError)} />
                                            : <div className="hint">An hour of overtime, × the company's overtime multiplier. Suggested: the salary ÷ {overtimeHours} h.</div>}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
            </>)}
            {placing && (
                <PhotoPositioner file={placing} onCancel={() => setPlacing(null)} onDone={(photo) => { setPlacing(null); void pick(photo); }} />
            )}
        </Modal>
    );
}
