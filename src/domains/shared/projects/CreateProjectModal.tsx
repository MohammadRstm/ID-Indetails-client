import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { errorMessage, toApiError } from "@/api/errors";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { fullName, useCurrentUser } from "@/app/session/useSession";
import { toast } from "@/shared/components/Feedback/toast";
import AmountField from "@/shared/components/Forms/AmountField";
import { WHOLE_AMOUNT } from "@/shared/format/limits";
import DateInput from "@/shared/components/Forms/DateInput";
import { FieldError } from "@/shared/components/Forms/Field";
import Select from "@/shared/components/Forms/Select";
import NumberField from "@/shared/components/Forms/NumberField";
import { AREA_M2, WORKERS } from "@/shared/format/limits";
import ProjectTypeSelect from "../projectTypes/ProjectTypeSelect";
import Modal from "@/shared/components/Overlays/Modal";
import { companyToday } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import { cx } from "@/shared/utils/cx";
import ClientModal from "../clients/ClientModal";
import ClientPicker from "../clients/ClientPicker";
import { useClient } from "../clients/clientsApi";
import { personName, useProjectOwners } from "../people/peopleApi";
import { StaffPicker } from "../../execution/staff/StaffPages";
import { DepartmentPicker } from "../../design/projects/departments/DepartmentPicker";
import { useCreateProject } from "./projectsApi";
import PercentField from "./PercentField";
import ProjectCodeFields from "./ProjectCodeFields";
import { buildingCodeError, buildingCodeOf, projectCodeError, typedCode } from "./projectCodes";
import TvaField from "./TvaField";
import FilledNote from "@/domains/shared/proton/FilledNote";
import { fillEmpty, useProtonForm } from "@/domains/shared/proton/formFill";

type CreateProjectModalProps = {
    domain: string;
    initialClient?: string | null;
    onClose: () => void;
};

/** A new project: a name, and optionally everything else (the prototype's P.CreateProject). */
export default function CreateProjectModal({ domain, initialClient, onClose }: CreateProjectModalProps) {
    const navigate = useNavigate();
    const permissions = usePermissions();
    const me = useCurrentUser();
    const create = useCreateProject();
    const execution = domain === "execution";
    const seesMoney = permissions.has(P.FINANCIAL_VIEW);
    const people = useProjectOwners(domain, permissions.has(P.EMPLOYEE_VIEW), permissions.canSeeDomain("design") && permissions.canSeeDomain("execution"));

    const [title, setTitle] = useState("");
    // until typed in (null), each code is its suggestion: the next code of the quarter, and the name's initials
    const [projectCode, setProjectCode] = useState<string | null>(null);
    const [buildingCode, setBuildingCode] = useState<string | null>(null);
    const [more, setMore] = useState(false);
    const [description, setDescription] = useState("");
    const [location, setLocation] = useState("");
    // what kind of work it is and how big, so the Ads page can tell what the company mostly gets
    const [typeId, setTypeId] = useState<number | null>(null);
    const [area, setArea] = useState("");
    // a reference price in CFA francs, for whoever sees the money: it is in no calculation
    const [cfaPrice, setCfaPrice] = useState(0);
    const [owner, setOwner] = useState(String(me.id));
    const [target, setTarget] = useState("");
    // a client is picked from the client list: without client:view, a Design project can only be internal
    const seesClients = permissions.has(P.CLIENT_VIEW);
    const [billing, setBilling] = useState<"client" | "internal">(seesClients || execution ? "client" : "internal");
    const [revenue, setRevenue] = useState(0);
    const [clientId, setClientId] = useState<number | null>(initialClient ? +initialClient : null);
    const [newClient, setNewClient] = useState<string | null>(null);
    const [workers, setWorkers] = useState("");
    const [dailyPay, setDailyPay] = useState(0);
    // TVA on what the client pays, as a percentage: 11% unless told otherwise
    const [tvaPct, setTvaPct] = useState<number | "">(11);
    // an Execution site's supervision fee, as a percentage of its work price: 10% unless told otherwise
    const [supervisionPct, setSupervisionPct] = useState<number | "">(10);
    // who oversees a site: chosen when it is created
    const [staffIds, setStaffIds] = useState<number[]>([]);
    // who works on a Design client project: each department gets a share of its payment, and only their people log on it
    const [departmentIds, setDepartmentIds] = useState<number[]>([]);
    // Proton fills the project's details, never its money: the "more details" section opens to show what it filled
    const proton = useProtonForm("new_project", null, (fill) => {
        const v = fill.newProject;
        const done: string[] = [];
        if (!v) return done;
        fillEmpty(title, v.title, setTitle, "title", done);
        fillEmpty(projectCode, v.projectCode && typedCode(v.projectCode), setProjectCode, "project code", done);
        fillEmpty(buildingCode, v.buildingCode && typedCode(v.buildingCode), setBuildingCode, "building code", done);
        if (v.clientId != null && clientId == null) { setClientId(v.clientId); done.push("client"); }
        fillEmpty(description, v.description, setDescription, "description", done);
        fillEmpty(location, v.location, setLocation, "location", done);
        fillEmpty(target, v.targetDate, setTarget, "target date", done);
        if (v.description || v.location || v.targetDate) setMore(true);
        return done;
    });
    const client = useClient(clientId);
    const execMoney = execution && billing === "client";
    // the money is set by whoever may see it; anyone else creates the project and leaves it to them
    const setsPayment = !execution && billing === "client" && permissions.has(P.FINANCIAL_WRITE);
    const setsPricing = execMoney && permissions.has(P.PROJECT_PRICING_MANAGE);
    // a Design price and its TVA are written with financial:write; an Execution site's TVA still with financial:view
    const setsTva = billing === "client" && permissions.has(execution ? P.FINANCIAL_VIEW : P.FINANCIAL_WRITE);
    const errors = useFormErrors();
    const titleError = title.trim() === "" && "Give the project a name.";
    const shownBuildingCode = buildingCode ?? buildingCodeOf(title);
    const codeError = projectCode != null && projectCodeError(projectCode);
    const buildingError = buildingCodeError(shownBuildingCode);
    // the API's refusal of a code (taken since, or not accepted) shows under it, until it is changed
    const failure = toApiError(create.error);
    const codeRefused = failure.code === "project_code_taken" ? failure.message : failure.fieldErrors.projectCode;
    const clientError = billing === "client" && clientId == null && "Choose who the project is for, or make it internal.";
    const choosesDepartments = !execution && billing === "client";
    const departmentsError = choosesDepartments && departmentIds.length === 0 && "Choose the departments working on it.";
    const ok = !titleError && !codeError && !buildingError && !clientError && !departmentsError;

    // Who can own it: the domain's admins and the super admins (the creator first, when they are one), never an employee.
    const owners = [
        ...(permissions.isAdmin ? [{ value: String(me.id), label: `${fullName(me)} (you)` }] : []),
        ...people.filter((p) => p.id !== me.id).map((p) => ({ value: String(p.id), label: personName(p) })),
    ];
    const ownerId = owners.some((o) => o.value === owner) ? owner : owners[0]?.value ?? "";
    const ownerError = !ownerId && "An admin or a super admin owns each project. Ask one to create it, or to give you the permission to see people.";

    async function submit(e?: FormEvent) {
        e?.preventDefault();
        if (create.isPending) return;
        if (!ok || ownerError) {
            // the owner sits with the optional details: open them to show why
            if (ownerError) setMore(true);
            errors.tried();
            return;
        }
        try {
            const project = await create.mutateAsync({
                title: title.trim(),
                // not typed in, the API gives the next code when it saves
                projectCode,
                buildingCode: shownBuildingCode,
                description: description.trim() || null,
                location: location.trim() || null,
                projectTypeId: typeId,
                areaM2: Number(area) > 0 ? Number(area) : null,
                cfaPrice: seesMoney && cfaPrice ? cfaPrice : null,
                domainCode: domain,
                billingType: execution ? "client" : billing,
                clientId: billing === "client" ? clientId : null,
                ownerId: +ownerId,
                targetDate: target || null,
                revenue: setsPayment && revenue ? revenue : null,
                tvaRate: setsTva ? (+tvaPct || 0) / 100 : null,
                supervisionRate: setsPricing ? (+supervisionPct || 0) / 100 : null,
                labourDefaults: execution && (workers !== "" || dailyPay) ? { workers: +workers || 0, dailyPay: dailyPay || 0 } : null,
                staffIds: execution ? staffIds : null,
                departmentIds: choosesDepartments ? departmentIds : null,
            });
            toast({
                text: `"${project.title}" created · active from today`,
                sub: "It is on everyone's active project list",
                icon: "checkCircle",
                actionLabel: "Open project",
                action: () => navigate(`/${domain}/projects/${project.id}`),
            });
            onClose();
            // Straight to Requirements: a new project's progress means nothing until it has some.
            navigate(`/${domain}/projects/${project.id}?tab=requirements`);
        } catch {
            // Shown in the foot.
        }
    }

    return (
        <Modal surfaceId="new_project"
            title="New project"
            sub="A project needs a name. Everything else is optional."
            onClose={onClose}
            foot={
                <>
                    <div className="grow">
                        {create.error && !codeRefused ? <FieldError message={errorMessage(create.error)} />
                            : billing === "client" && client.data ? `For ${client.data.displayName} · starts today · becomes active`
                                : "Starts today · becomes active"}
                    </div>
                    <button className="btn" onClick={onClose}>Cancel</button>
                    <button className="btn btn-primary" disabled={create.isPending} onClick={() => submit()}>{create.isPending ? "Creating…" : "Create project"}</button>
                </>
            }
        >
            <div {...proton.guard}>
                <FilledNote fields={proton.filled} />
                <form onSubmit={submit}>
                    <div className="field">
                        <label className="label required" htmlFor="np-title">Project name</label>
                        <input id="np-title" className="input" style={{ height: 44, fontSize: 16, fontWeight: 600 }} autoFocus placeholder={execution ? "e.g. Achrafieh apartment fit-out" : "e.g. Villa Mounir interiors"}
                            value={title} onChange={(e) => setTitle(e.target.value)} onBlur={errors.touch("title")} />
                        {errors.show("title", titleError) ? <FieldError message={errors.show("title", titleError)} />
                            : <div className="hint">Press Enter to create. You can add details later.</div>}
                    </div>

                    <ProjectCodeFields domain={domain} projectCode={projectCode} buildingCode={buildingCode} suggestedBuildingCode={buildingCodeOf(title)}
                        onProjectCode={(code) => { if (create.error) create.reset(); setProjectCode(code); }} onBuildingCode={setBuildingCode}
                        projectCodeError={codeError} buildingCodeError={buildingError} refused={codeRefused} errors={errors} />

                    {execution && (
                        <div className="field mt">
                            <label className="label">Site staff</label>
                            <StaffPicker value={staffIds} onChange={setStaffIds} />
                            <div className="hint">Who oversees the site: they report its ground labour and write its daily logs. Optional: add them on the site when it needs them.</div>
                        </div>
                    )}

                    {execution ? (
                        <div className="hint mt">Every Execution project is for a client. Its price is set when a bill of quantities is agreed with them.</div>
                    ) : (
                        <div className="grid g-2 mt">
                            <div className="field">
                                <label className="label required">Project type</label>
                                <div className="seg">
                                    <button type="button" className={cx("seg-btn", billing === "client" && "on")} disabled={!seesClients}
                                        title={seesClients ? undefined : "Picking a client needs “View clients”"} onClick={() => setBilling("client")}>Client project</button>
                                    <button type="button" className={cx("seg-btn", billing === "internal" && "on")} onClick={() => setBilling("internal")}>Internal</button>
                                </div>
                            </div>
                            {(setsPayment || billing !== "client") && <div className="field">
                                <label className="label optional" htmlFor="np-pay">Customer payment</label>
                                {setsPayment
                                    ? <AmountField id="np-pay" value={revenue} currencies={false} onChange={setRevenue} />
                                    : <div className="hint" style={{ paddingTop: 9 }}>Internal project - labour and expenses are tracked as company cost.</div>}
                            </div>}
                        </div>
                    )}
                    {setsPayment && (
                        <div className="grid g-2 mt-s">
                            <TvaField id="np-tva" value={tvaPct} onChange={setTvaPct} />
                            <div className="hint" style={{ paddingTop: 26 }}>
                                The payment is optional now - you can add or change it, and its TVA, until the project is completed.
                            </div>
                        </div>
                    )}

                    {billing === "client" ? (
                        <div className="field mt">
                            <label className="label required">Client</label>
                            {seesClients ? (
                                <>
                                    <ClientPicker domain={domain} value={clientId} onChange={setClientId}
                                        onCreate={permissions.has(P.CLIENT_CREATE) ? (typed) => setNewClient(typed) : undefined} />
                                    {errors.show("client", clientError) ? <FieldError message={errors.show("client", clientError)} />
                                        : <div className="hint">Required - this is how the project's revenue is attributed. Clients never sign in.</div>}
                                </>
                            ) : <FieldError message="Picking a client needs “View clients”, which you don't have." />}
                        </div>
                    ) : (
                        <div className="hint mt">Internal projects have no client: their labour and expenses are tracked as company cost.</div>
                    )}

                    {choosesDepartments && (
                        <div className="field mt">
                            <label className="label required">Departments</label>
                            <DepartmentPicker value={departmentIds} onChange={setDepartmentIds} />
                            {errors.show("departments", departmentsError) ? <FieldError message={errors.show("departments", departmentsError)} />
                                : <div className="hint">Each one gets an equal share of the payment to start, adjusted later. Only their people log hours on it.</div>}
                        </div>
                    )}

                    <div className={cx("mt", seesMoney && "grid g-2")}>
                        <div className="field">
                            <label className="label" htmlFor="np-location">Location</label>
                            <input id="np-location" className="input" maxLength={200} placeholder={`Optional - e.g. ${execution ? "Achrafieh, Beirut" : "Broummana, Mount Lebanon"}`}
                                value={location} onChange={(e) => setLocation(e.target.value)} />
                        </div>
                        {seesMoney && (
                            <div className="field">
                                <label className="label optional" htmlFor="np-cfa">CFA price</label>
                                <AmountField id="np-cfa" value={cfaPrice || null} currency="CFA" currencies={false} shape={WHOLE_AMOUNT} onChange={setCfaPrice} />
                                <div className="hint">For reference - it is in no calculation.</div>
                            </div>
                        )}
                    </div>

                    <div className="grid g-2 mt">
                        <div className="field">
                            <label className="label optional" htmlFor="np-type">Building type</label>
                            <ProjectTypeSelect id="np-type" value={typeId} onChange={setTypeId} />
                        </div>
                        <div className="field">
                            <label className="label optional" htmlFor="np-area">Area (m²)</label>
                            <NumberField id="np-area" shape={AREA_M2} placeholder="Optional - e.g. 450" value={area} onChange={setArea} />
                        </div>
                    </div>

                    {setsPricing && (
                        <div className="np-money mt">
                            <div className="u" style={{ marginBottom: 8 }}>Money</div>
                            <div className="grid g-2">
                                <PercentField id="np-supervision" label="Supervision" value={supervisionPct} onChange={setSupervisionPct} />
                                {setsTva && <TvaField id="np-tva" value={tvaPct} onChange={setTvaPct} />}
                            </div>
                            <div className="hint" style={{ marginTop: 6 }}>
                                Supervision is a percentage of the work price, and TVA is charged on the work price only. The price itself is set when a bill of quantities is agreed.
                            </div>
                        </div>
                    )}

                    {!more ? (
                        <button type="button" className="btn btn-quiet btn-sm mt" onClick={() => setMore(true)}><Icon name="plus" />Add details (optional)</button>
                    ) : (
                        <div className="stack mt">
                            <div className="field">
                                <label className="label" htmlFor="np-desc">Description</label>
                                <textarea id="np-desc" className="textarea" style={{ minHeight: 60 }} placeholder="Optional - what is this project about?"
                                    value={description} onChange={(e) => setDescription(e.target.value)} />
                            </div>
                            <div className="grid g-2">
                                <div className="field">
                                    <label className="label required" htmlFor="np-owner">Project owner</label>
                                    <Select id="np-owner" value={ownerId} onChange={setOwner} options={owners} />
                                    <FieldError message={errors.show("owner", ownerError)} />
                                </div>
                                <div className="field">
                                    <label className="label" htmlFor="np-target">Target completion</label>
                                    <DateInput id="np-target" className="input mono" value={target} min={companyToday()} placeholder="Optional" onChange={setTarget} />
                                </div>
                            </div>
                            {execution && (
                                <div>
                                    <div className="grid g-2">
                                        <div className="field">
                                            <label className="label" htmlFor="np-workers">Ground workers per day (avg)</label>
                                            <NumberField id="np-workers" shape={WORKERS} placeholder="Optional - e.g. 8" value={workers} onChange={setWorkers} />
                                        </div>
                                        <div className="field">
                                            <label className="label optional" htmlFor="np-daypay">Cost per ground worker per day (avg)</label>
                                            <AmountField id="np-daypay" value={dailyPay} currencies={false} onChange={setDailyPay} />
                                        </div>
                                    </div>
                                    <div className="hint" style={{ marginTop: 5 }}>
                                        Each week's labour report starts from these numbers. They can be changed later from the project's Weekly labour panel.
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="banner mt">
                        <Icon name="info" />
                        <div>
                            <b>What happens next</b>
                            <div className="muted" style={{ marginTop: 3 }}>
                                The project is created as <b>Active</b> with today's date as its start date and appears on every employee's
                                active list. Employees can log work against it immediately.
                            </div>
                        </div>
                    </div>
                </form>

                {newClient != null && (
                    <ClientModal domain={domain} prefillName={newClient} onClose={(saved) => { setNewClient(null); if (saved) setClientId(saved.id); }} />
                )}
            </div>
        </Modal>
    );
}
