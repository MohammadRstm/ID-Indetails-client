import { COUNTRIES } from "@/shared/format/phone";
import Select from "./Select";

const OPTIONS = [{ value: "", label: "Not set" }, ...COUNTRIES.map((c) => ({ value: c.iso, label: c.name }))];

type Props = {
    id?: string;
    /** The ISO code ("LB"), or empty for none. */
    value: string;
    onChange: (iso: string) => void;
    "aria-label"?: string;
};

/** A country picked from the phone field's list of countries, searched by name, or none. */
export default function CountrySelect({ id, value, onChange, ...rest }: Props) {
    return <Select id={id} value={value.toUpperCase()} options={OPTIONS} onChange={onChange} aria-label={rest["aria-label"]} searchPlaceholder="Search countries…" />;
}
