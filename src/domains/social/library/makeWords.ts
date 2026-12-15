import { money } from "@/shared/format/money";
import type { SocialAssetOrigin, SocialGeneration, SocialGenerationKind } from "./libraryApi";

/** What each of Higgsfield's recipes makes, in the order they are offered. */
export const KIND_WORDS: Record<SocialGenerationKind, { label: string; hint: string }> = {
    animate: { label: "A short video", hint: "The camera moves slowly over the picture, or only the trees, water and clouds move." },
    transition: { label: "From one picture to another", hint: "One continuous move from this picture to a second, say from a render to the house as built." },
    relight: { label: "Another light", hint: "The same picture at another time of day or in other weather." },
    stage: { label: "A room furnished", hint: "An empty room, furnished. It shows what the room could be: never caption it as built work." },
};

/** What was done, as a library item made by it is described. */
const DONE: Record<SocialGenerationKind, string> = {
    animate: "Animated",
    transition: "A transition",
    relight: "Relit",
    stage: "Staged",
};

const PRESETS: Record<string, string> = {
    push_in: "Push in",
    orbit: "Orbit",
    pan: "Pan",
    rise: "Rise",
    gentle_life: "Still camera, gentle movement",
    smooth: "Smooth",
    golden_hour: "Golden hour",
    dusk: "Dusk",
    night: "Night",
    overcast: "Overcast",
    rain: "Rain",
    contemporary: "Contemporary",
    warm_minimal: "Warm minimal",
    classic: "Classic",
    mediterranean: "Mediterranean",
};

/** A preset's name; one the client doesn't know yet is shown as the API names it. */
export const presetWord = (preset: string) => PRESETS[preset] ?? preset.replace(/_/g, " ");

/** "Relit (golden hour) from Lobby": what a library item made with AI was made from. */
export const madeFromWords = (origin: Pick<SocialAssetOrigin, "kind" | "preset" | "source">) =>
    `${DONE[origin.kind]} (${presetWord(origin.preset).toLowerCase()}) from ${origin.source.name}`;

/** A job as a line: "A short video of Lobby". */
export const jobWords = (job: Pick<SocialGeneration, "kind" | "source">) => `${KIND_WORDS[job.kind].label} of ${job.source.name}`;

/** A price in dollars, to the cent: "$0.56", "$50.00". */
export const usd = (amount: number) => money.exact(amount, "USD", { cents: true, twoDecimals: true });
