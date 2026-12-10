import Select from "@/shared/components/Forms/Select";
import { useProjectTypes, type ProjectTypeRef } from "./projectTypesApi";

type Props = {
    id?: string;
    /** The type picked, or null for none. */
    value: number | null;
    onChange: (id: number | null) => void;
    /** The project's type as saved: still offered when it has been archived since, so editing doesn't lose it. */
    current?: ProjectTypeRef | null;
};

/** A project's type, picked from the company's active types in their order, or none. */
export default function ProjectTypeSelect({ id, value, onChange, current }: Props) {
    const types = useProjectTypes();
    const active = types.data ?? [];
    // until the list loads, the saved type shows as itself
    const kept = current && !active.some((t) => t.id === current.id);
    const options = [
        { value: "", label: "No type" },
        ...active.map((t) => ({ value: String(t.id), label: t.name })),
        ...(kept ? [{ value: String(current.id), label: types.data ? `${current.name} (archived)` : current.name }] : []),
    ];
    return <Select id={id} value={value == null ? "" : String(value)} options={options} onChange={(v) => onChange(v ? Number(v) : null)} />;
}
