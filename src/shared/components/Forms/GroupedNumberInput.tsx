import type { InputHTMLAttributes, KeyboardEvent } from "react";
import type { NumberShape } from "@/shared/format/limits";
import { groupedNumber } from "./groupedNumber";

type GroupedNumberInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
    /** The number as kept, without commas ("-1500.5"); empty for none. */
    value: string;
    /** The next number, without commas; not called for a key the shape refuses. */
    onChange: (plain: string) => void;
    /** How many digits and decimals it takes; null takes any, for fields that say what is wrong under themselves. */
    shape?: NumberShape | null;
    /** Whether a minus typed in front is kept, for amounts that can be below zero. */
    signed?: boolean;
};

/**
 * A plain input for a number that shows commas between the thousands as it is typed (3,333 or -1,500.50), for the
 * fields that aren't an AmountField: grid cells, amounts that can be below zero, quantities. What it hands up has no
 * commas.
 */
export default function GroupedNumberInput({ value, onChange, shape = null, signed = false, onKeyDown, inputMode = "decimal", ...rest }: GroupedNumberInputProps) {
    const input = groupedNumber(value, shape, signed);
    return (
        <input {...rest} inputMode={inputMode} value={input.value}
            onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { input.onKeyDown(e); onKeyDown?.(e); }}
            onChange={(e) => { const next = input.next(e); if (next != null) onChange(next); }} />
    );
}
