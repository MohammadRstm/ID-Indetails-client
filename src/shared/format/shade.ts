/**
 * How good or bad a figure is, as a colour: red for bad (the darker, the worse), green for good (the lighter, the
 * better). Undefined leaves the figure in the normal ink: it is neither, or it is too early to tell.
 */
export type Shade = "bad-3" | "bad-2" | "bad-1" | "good-1" | "good-2" | "good-3";

const SHADES: Shade[] = ["bad-3", "bad-2", "bad-1", "good-1", "good-2", "good-3"];

/** The shade of a value by five rising limits: under the first is the worst, from the last on is the best. */
function byLimits(value: number, limits: [number, number, number, number, number]): Shade {
    return SHADES[limits.filter((limit) => value >= limit).length];
}

/** The classes for a shade (client.css). */
export const shadeClass = (shade: Shade | undefined) => (shade ? `shade shade-${shade}` : undefined);

/** A profit margin (0.35 is 35%): green from 15%, as the margin badges, and the worst red from a 20% loss. */
export function marginShade(margin: number | null | undefined): Shade | undefined {
    return margin == null ? undefined : byLimits(margin, [-0.2, 0, 0.15, 0.25, 0.4]);
}

/** Money in against money spent. Costs with nothing in are the worst; nothing on either side says nothing. */
export function profitShade(revenue: number, cost: number): Shade | undefined {
    if (revenue <= 0) return cost > 0 ? "bad-3" : undefined;
    return marginShade((revenue - cost) / revenue);
}

/** What is still owed, as a share of everything agreed. Green up to 40%, never while part of it is overdue. */
export function owedShade(owed: number, received: number, overdue = 0): Shade | undefined {
    const agreed = owed + received;
    if (agreed <= 0) return undefined;
    const shade = byLimits(1 - owed / agreed, [0.2, 0.4, 0.6, 0.75, 0.9]);
    return overdue > 0.5 && shade.startsWith("good") ? "bad-1" : shade;
}

/** A figure that should hold up or grow, against the period before. About the same (within 5%) is good. */
export function changeShade(value: number, previous: number | null | undefined): Shade | undefined {
    return previous ? byLimits(value / previous, [0.7, 0.85, 0.95, 1.05, 1.2]) : undefined;
}

/** How many of a group did what is expected of all of them, such as logging their hours. */
export function shareShade(done: number, of: number): Shade | undefined {
    return of > 0 ? byLimits(done / of, [0.2, 0.4, 0.6, 0.75, 0.9]) : undefined;
}
