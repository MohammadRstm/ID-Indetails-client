import type { Schemas } from "@/api/types";

/**
 * The named parts of a page Proton scrolls to (the API's ProtonSpot, 22 Dec 2026). A page marks each part with
 * `spotProps` (or a shared component's `spot` prop), and each row of a spot's list with `rowProps`; Proton never sends
 * a position, only these names. The scrolling itself is in domains/shared/proton/spots.ts.
 */
export type ProtonSpot = NonNullable<Schemas["ProtonSpot"]>;
export type ProtonRowKind = NonNullable<Schemas["ProtonRefType"]>;

/** The attribute that marks a part of a page as a spot; nothing when the part has none. */
export function spotProps(spot: ProtonSpot | null | undefined): { "data-proton-spot"?: ProtonSpot } {
    return spot ? { "data-proton-spot": spot } : {};
}

/** The attribute that marks one row of a spot's list as the record it shows. */
export function rowProps(kind: ProtonRowKind, id: number): { "data-proton-row": string } {
    return { "data-proton-row": `${kind}:${id}` };
}
