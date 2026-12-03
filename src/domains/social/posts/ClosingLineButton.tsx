import { endsWithClosingLine, withClosingLine } from "./postRules";

type Props = {
    /** The company's closing line, or nothing when it has none (then there is no button). */
    line: string | null | undefined;
    text: string;
    onChange: (text: string) => void;
    /** What the button is called for people who can't see where it sits. */
    label?: string;
};

/** Adds the company's closing line to a text, on a paragraph of its own, once: with it at the end already, the button is off. */
export default function ClosingLineButton({ line, text, onChange, label = "Add closing line" }: Props) {
    if (!line?.trim()) return null;
    return (
        <button type="button" className="btn btn-sm closing-line" aria-label={label} title={line} disabled={endsWithClosingLine(text, line)}
            onClick={() => onChange(withClosingLine(text, line))}>
            Add closing line
        </button>
    );
}
