import { useState } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { errorMessage } from "@/api/errors";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { loadFailed } from "@/api/queryState";
import Empty from "@/shared/components/Feedback/Empty";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { FieldError } from "@/shared/components/Forms/Field";
import Icon from "@/shared/icons/Icon";
import { saved } from "./settingsToasts";
import { TYPE_NAME_MAX, useArchiveType, useDeleteType, useReorderTypes, useSaveType, type ListedType, type TypeList } from "./typeListApi";

/** What the list says of its own types. */
type Words = {
    title: string;
    sub: string;
    /** For a list that couldn't load: "the project types". */
    what: string;
    /** The new name's placeholder. */
    example: string;
    /** Under a type nothing has. */
    unused: string;
    none: string;
    addFirst: string;
};

/**
 * A list of types kept in Settings (the company's project types, the sites' work types): added, renamed in place, moved,
 * and archived rather than lost. An archived type can't be picked any more, but whatever has it keeps it; the archived
 * ones are listed last. A type nothing has can be deleted outright; one in use can only be archived.
 */
export default function TypeListPanel({ list, types, words }: { list: TypeList; types: UseQueryResult<ListedType[]>; words: Words }) {
    const reorder = useReorderTypes(list);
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
                    <div className="panel-title">{words.title}</div>
                    <div className="panel-sub">{words.sub}</div>
                </div>
                {!adding && <div className="panel-tools"><button className="btn btn-sm" onClick={() => setAdding(true)}><Icon name="plus" />Add type</button></div>}
            </div>
            <div className="panel-body">
                {loadFailed(types) ? <LoadError error={types.error} retry={() => types.refetch()} what={words.what} />
                    : !types.data ? <SkeletonLines lines={4} /> : (
                        <>
                            {adding && <TypeRow list={list} words={words} type={null} onDone={() => setAdding(false)} />}
                            {active.map((t, i) => (
                                <TypeRow key={t.id} list={list} words={words} type={t}
                                    onUp={i > 0 ? () => move(i, -1) : undefined} onDown={i < active.length - 1 ? () => move(i, 1) : undefined} />
                            ))}
                            {archived.map((t) => <TypeRow key={t.id} list={list} words={words} type={t} />)}
                            {!active.length && !archived.length && !adding && <Empty art="search" title={words.none} text={words.addFirst} />}
                            {reorder.error != null && <div className="err mt-s" style={{ fontSize: 12 }}><Icon name="alert" /><ErrorMessage error={reorder.error} /></div>}
                        </>
                    )}
            </div>
        </div>
    );
}

/** One type: its name, renamed in place, archived or restored, deleted when nothing has it, and moved; or the new type being named. */
function TypeRow({ list, words, type, onUp, onDown, onDone }: {
    list: TypeList; words: Words; type: ListedType | null; onUp?: () => void; onDown?: () => void; onDone?: () => void;
}) {
    const save = useSaveType(list);
    const archive = useArchiveType(list);
    const remove = useDeleteType(list);
    const [confirming, setConfirming] = useState(false);
    const [name, setName] = useState<string | null>(type ? null : "");
    const [touched, setTouched] = useState(false);
    const editing = name != null;
    const typed = name?.trim() ?? "";
    const nameError = (touched && !typed && "Give the type a name.")
        || (typed.length > TYPE_NAME_MAX && `At most ${TYPE_NAME_MAX} characters.`)
        || (save.error != null && errorMessage(save.error))
        || undefined;

    const stop = () => { setName(type ? null : ""); setTouched(false); save.reset(); onDone?.(); };
    function submit() {
        if (save.isPending) return;
        setTouched(true);
        if (!typed || typed.length > TYPE_NAME_MAX) return;
        save.mutate({ id: type?.id ?? null, name: typed }, {
            onSuccess: () => { saved(type ? "Type renamed" : "Type added", typed)(); setName(null); setTouched(false); onDone?.(); },
        });
    }

    return (
        <div className="switch-row">
            <div className="grow">
                {editing ? (
                    <>
                        <input className="input" autoFocus aria-label="Type name" placeholder={words.example} value={name}
                            onChange={(e) => { setName(e.target.value); setTouched(true); save.reset(); }}
                            onKeyDown={(e) => { if (e.key === "Enter") submit(); if (e.key === "Escape") stop(); }} />
                        <FieldError message={nameError} />
                    </>
                ) : (
                    <>
                        <div style={{ fontWeight: 600, opacity: type!.archived ? 0.6 : 1 }}>{type!.name}</div>
                        {type!.archived && <p>Archived: it can't be picked any more.</p>}
                        {!type!.inUse && !type!.archived && <p>{words.unused}</p>}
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
                    {/* whatever has it keeps it: it can only be archived */}
                    {!type!.inUse && (
                        <button className="btn btn-sm btn-quiet" onClick={() => { remove.reset(); archive.reset(); setConfirming(true); }}>Delete</button>
                    )}
                </div>
            )}
        </div>
    );
}
