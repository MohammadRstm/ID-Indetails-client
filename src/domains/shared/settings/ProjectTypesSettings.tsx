import { useState } from "react";
import { errorMessage } from "@/api/errors";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { loadFailed } from "@/api/queryState";
import Empty from "@/shared/components/Feedback/Empty";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { FieldError } from "@/shared/components/Forms/Field";
import Icon from "@/shared/icons/Icon";
import {
    PROJECT_TYPE_NAME_MAX, useArchiveProjectType, useDeleteProjectType, useProjectTypes, useReorderProjectTypes, useSaveProjectType, type ProjectType,
} from "../projectTypes/projectTypesApi";
import { saved } from "./settingsToasts";

/**
 * The company's project types (Villa, Apartment building, Interior…): one list for every business, picked on a project
 * to say what kind of work it is, so the Ads page can tell what the company mostly gets. Only whoever manages the
 * company's settings (a super admin) sees it. An archived type can't be picked any more, but the projects that have it
 * keep it; the archived ones are listed last. A type no project has can be deleted outright; one in use can only be archived.
 */
export default function ProjectTypesSettings() {
    const types = useProjectTypes(true);
    const reorder = useReorderProjectTypes();
    const [adding, setAdding] = useState(false);
    const active = (types.data ?? []).filter((t) => !t.archived);
    const archived = (types.data ?? []).filter((t) => t.archived);

    // the order is of the types that can be picked: the archived ones have none
    function move(index: number, by: -1 | 1) {
        const ids = active.map((t) => t.id);
        [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
        reorder.mutate(ids, { onSuccess: saved("Order saved", "Applies straight away") });
    }

    return (
        <div className="panel">
            <div className="panel-head">
                <div>
                    <div className="panel-title">Project types</div>
                    <div className="panel-sub">What kind of work a project is. One list for every business, shown in this order on the project form.</div>
                </div>
                {!adding && <div className="panel-tools"><button className="btn btn-sm" onClick={() => setAdding(true)}><Icon name="plus" />Add type</button></div>}
            </div>
            <div className="panel-body">
                {loadFailed(types) ? <LoadError error={types.error} retry={() => types.refetch()} what="the project types" />
                    : !types.data ? <SkeletonLines lines={4} /> : (
                        <>
                            {adding && <TypeRow type={null} onDone={() => setAdding(false)} />}
                            {active.map((t, i) => (
                                <TypeRow key={t.id} type={t}
                                    onUp={i > 0 ? () => move(i, -1) : undefined} onDown={i < active.length - 1 ? () => move(i, 1) : undefined} />
                            ))}
                            {archived.map((t) => <TypeRow key={t.id} type={t} />)}
                            {!active.length && !archived.length && !adding && <Empty art="search" title="No project types yet" text="Add the first one: projects can then be given it." />}
                            {reorder.error != null && <div className="err mt-s" style={{ fontSize: 12 }}><Icon name="alert" /><ErrorMessage error={reorder.error} /></div>}
                        </>
                    )}
            </div>
        </div>
    );
}

/** One type: its name, renamed in place, archived or restored, deleted when no project has it, and moved; or the new type being named. */
function TypeRow({ type, onUp, onDown, onDone }: {
    type: ProjectType | null; onUp?: () => void; onDown?: () => void; onDone?: () => void;
}) {
    const save = useSaveProjectType();
    const archive = useArchiveProjectType();
    const remove = useDeleteProjectType();
    const [confirming, setConfirming] = useState(false);
    const [name, setName] = useState<string | null>(type ? null : "");
    const [touched, setTouched] = useState(false);
    const editing = name != null;
    const typed = name?.trim() ?? "";
    const nameError = (touched && !typed && "Give the type a name.")
        || (typed.length > PROJECT_TYPE_NAME_MAX && `At most ${PROJECT_TYPE_NAME_MAX} characters.`)
        || (save.error != null && errorMessage(save.error))
        || undefined;

    const stop = () => { setName(type ? null : ""); setTouched(false); save.reset(); onDone?.(); };
    function submit() {
        if (save.isPending) return;
        setTouched(true);
        if (!typed || typed.length > PROJECT_TYPE_NAME_MAX) return;
        save.mutate({ id: type?.id ?? null, name: typed }, {
            onSuccess: () => { saved(type ? "Type renamed" : "Type added", typed)(); setName(null); setTouched(false); onDone?.(); },
        });
    }

    return (
        <div className="switch-row">
            <div className="grow">
                {editing ? (
                    <>
                        <input className="input" autoFocus aria-label="Type name" placeholder="e.g. Villa" value={name}
                            onChange={(e) => { setName(e.target.value); setTouched(true); save.reset(); }}
                            onKeyDown={(e) => { if (e.key === "Enter") submit(); if (e.key === "Escape") stop(); }} />
                        <FieldError message={nameError} />
                    </>
                ) : (
                    <>
                        <div style={{ fontWeight: 600, opacity: type!.archived ? 0.6 : 1 }}>{type!.name}</div>
                        {type!.archived && <p>Archived: it can't be picked any more.</p>}
                        {!type!.inUse && !type!.archived && <p>No project has it yet.</p>}
                        {(archive.error ?? remove.error) != null && (
                            <div className="err mt-s" style={{ fontSize: 12 }}><Icon name="alert" /><ErrorMessage error={archive.error ?? remove.error} /></div>
                        )}
                    </>
                )}
            </div>
            {editing ? (
                <div className="row" style={{ gap: 6 }}>
                    <button className="btn btn-sm btn-primary" disabled={save.isPending} onClick={submit}>{type ? "Save" : "Add"}</button>
                    <button className="btn btn-sm" onClick={stop}>Cancel</button>
                </div>
            ) : confirming ? (
                <div className="row" style={{ gap: 6 }}>
                    <span className="muted" style={{ fontSize: 12 }}>Delete {type!.name} for good?</span>
                    <button className="btn btn-sm btn-danger" disabled={remove.isPending}
                        onClick={() => remove.mutate(type!.id, { onSuccess: saved("Type deleted", type!.name), onSettled: () => setConfirming(false) })}>Delete</button>
                    <button className="btn btn-sm" onClick={() => setConfirming(false)}>Keep</button>
                </div>
            ) : (
                <div className="row" style={{ gap: 6 }}>
                    {!type!.archived && (
                        <>
                            <button className="icon-btn" aria-label={`Move ${type!.name} up`} disabled={!onUp} onClick={onUp}><Icon name="chevronUp" /></button>
                            <button className="icon-btn" aria-label={`Move ${type!.name} down`} disabled={!onDown} onClick={onDown}><Icon name="chevronDown" /></button>
                        </>
                    )}
                    <button className="btn btn-sm btn-quiet" onClick={() => setName(type!.name)}>Rename</button>
                    <button className="btn btn-sm btn-quiet" disabled={archive.isPending}
                        onClick={() => archive.mutate({ id: type!.id, archive: !type!.archived }, { onSuccess: saved(type!.archived ? "Type restored" : "Type archived", type!.name) })}>
                        {type!.archived ? "Restore" : "Archive"}
                    </button>
                    {/* the projects that have it keep it: it can only be archived */}
                    {!type!.inUse && (
                        <button className="btn btn-sm btn-quiet" onClick={() => { remove.reset(); archive.reset(); setConfirming(true); }}>Delete</button>
                    )}
                </div>
            )}
        </div>
    );
}
