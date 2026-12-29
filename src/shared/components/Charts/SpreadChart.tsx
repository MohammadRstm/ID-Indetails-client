import { useRef } from "react";
import { tip } from "@/shared/components/Overlays/tip";
import { clickable } from "@/shared/utils/clickable";
import { niceMax, useWidth } from "./core";

export type SpreadPoint = { id: number; label: string; sub?: string; value: number };

type SpreadChartProps = {
    points: SpreadPoint[];
    average: number;
    /** The average give or take the standard deviation, shaded behind the points. */
    usual?: { from: number; to: number } | null;
    /** The axis. */
    format: (v: number) => string;
    /** A point's own value, in full. */
    formatPoint: (v: number) => string;
    /** What the chart shows, for screen readers. */
    title: string;
    height?: number;
    onOpen?: (id: number) => void;
};

/** Points above and below their average: values up the side, one point after another along the bottom. */
export default function SpreadChart({ points, average, usual, format, formatPoint, title, height = 260, onOpen }: SpreadChartProps) {
    const ref = useRef<HTMLDivElement>(null);
    const w = useWidth(ref, 640);
    const mL = 46, mR = 14, mT = 14, mB = 12;
    const iw = Math.max(60, w - mL - mR), ih = height - mT - mB;
    const max = niceMax(Math.max(1, usual?.to ?? 0, ...points.map((p) => p.value)));
    const X = (i: number) => mL + (iw * (i + 0.5)) / Math.max(1, points.length);
    const Y = (v: number) => mT + ih - (v / max) * ih;

    return (
        <div className="chart-wrap" ref={ref}>
            <svg className="chart" width={w} height={height} role="group" aria-label={title}>
                {usual && <rect className="sp-band" x={mL} y={Y(usual.to)} width={iw} height={Math.max(1, Y(usual.from) - Y(usual.to))} />}
                {[0, max / 4, max / 2, (max * 3) / 4, max].map((t) => (
                    <g key={t}>
                        <line className="gl" x1={mL} y1={Y(t)} x2={mL + iw} y2={Y(t)} />
                        <text x={mL - 8} y={Y(t) + 3.5} textAnchor="end">{format(t)}</text>
                    </g>
                ))}
                <line className="sp-avg" x1={mL} y1={Y(average)} x2={mL + iw} y2={Y(average)} />
                {points.map((p, i) => (
                    <g key={p.id}>
                        <line className="sp-stem" x1={X(i)} y1={Y(average)} x2={X(i)} y2={Y(p.value)} />
                        <circle className="dot-mark sp-dot" cx={X(i)} cy={Y(p.value)} r="6" aria-label={`${p.label}: ${formatPoint(p.value)}`}
                            {...(onOpen ? clickable(() => { tip.hide(); onOpen(p.id); }, "link") : { role: "img" })}
                            onMouseMove={(e) => tip.show(e, [{ big: p.label }, { k: p.sub ?? "", v: formatPoint(p.value) }])}
                            onMouseLeave={() => tip.hide()} />
                    </g>
                ))}
            </svg>
        </div>
    );
}
