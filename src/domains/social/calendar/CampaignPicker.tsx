import { useCallback, useState, type KeyboardEvent } from "react";
import Popover from "@/shared/components/Overlays/Popover";
import Icon from "@/shared/icons/Icon";
import { cx } from "@/shared/utils/cx";

export type PickableCampaign = { id: number; name: string; project?: string | null };

type Props = {
    id?: string;
    options: PickableCampaign[];
    value: number[];
    onChange: (ids: number[]) => void;
    max: number;
};

/** Campaigns picked from a searchable list, each shown as a bubble that removes it when clicked. */
export default function CampaignPicker({ id, options, value, onChange, max }: Props) {
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const [width, setWidth] = useState(300);
    // the panel is placed after it mounts, so the search box takes focus once it can
    const focusSearch = useCallback((el: HTMLInputElement | null) => { if (el) requestAnimationFrame(() => el.focus()); }, []);
    const full = value.length >= max;
    const q = query.trim().toLowerCase();
    const left = options.filter((c) => !value.includes(c.id)
        && (!q || c.name.toLowerCase().includes(q) || (c.project ?? "").toLowerCase().includes(q)));
    const chosen = value.map((v) => options.find((c) => c.id === v)).filter((c): c is PickableCampaign => c != null);

    const add = (c: PickableCampaign | undefined) => {
        if (!c || full) return;
        onChange([...value, c.id]);
        setQuery("");
        setActive(0);
    };

    function onKey(e: KeyboardEvent<HTMLInputElement>) {
        if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, left.length - 1)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
        else if (e.key === "Enter") { e.preventDefault(); add(left[active]); }
    }

    return (
        <>
            <Popover floating align="left" width={width} trigger={(open, toggle) => (
                <button type="button" id={id} className={cx("input sel-btn", open && "on")} disabled={full}
                    onClick={(e) => { if (!open) { setQuery(""); setActive(0); setWidth(e.currentTarget.offsetWidth); } toggle(); }}
                    aria-haspopup="listbox" aria-expanded={open}>
                    <Icon name="search" />
                    <span className="sel-val muted">{full ? `${max} campaigns chosen` : "Search campaigns…"}</span>
                    <Icon name="chevronDown" className="sel-chev" />
                </button>
            )}>
                <div className="sel-search">
                    <Icon name="search" />
                    <input ref={focusSearch} value={query} placeholder="Campaign or project" aria-label="Search campaigns"
                        onChange={(e) => { setQuery(e.target.value); setActive(0); }} onKeyDown={onKey} />
                </div>
                <div className="sel-list" role="listbox" aria-label="Campaigns to add" style={{ maxHeight: 280 }}>
                    {left.map((c, i) => (
                        <div key={c.id} role="option" aria-selected={false} className={cx("sel-opt", i === active && "act", full && "dis")}
                            onMouseDown={(e) => e.preventDefault()} onMouseMove={() => active !== i && setActive(i)} onClick={() => add(c)}>
                            <span className="trunc">{c.name}{c.project && <span className="muted"> · {c.project}</span>}</span>
                        </div>
                    ))}
                    {left.length === 0 && <div className="sel-empty">{q ? `Nothing matches “${query}”` : "Every campaign is chosen."}</div>}
                </div>
            </Popover>
            {chosen.length > 0 && (
                <div className="chips mt-s" aria-label="Chosen campaigns">
                    {chosen.map((c) => (
                        <button key={c.id} type="button" className="chip on" style={{ maxWidth: "100%" }} aria-label={`Remove ${c.name}`}
                            title={c.project ?? undefined} onClick={() => onChange(value.filter((v) => v !== c.id))}>
                            <span className="trunc">{c.name}</span> <Icon name="x" />
                        </button>
                    ))}
                </div>
            )}
        </>
    );
}
