import { ChipGroup, type ChipOption } from "@/shared/components/Forms/Filters";
import { PlatformName } from "./PlatformLogo";
import type { PlatformFilter } from "./posts/postRules";

const OPTIONS: ChipOption<PlatformFilter>[] = [
    { value: "all", label: "All" },
    { value: "facebook", label: <PlatformName platform="facebook" size={14} /> },
    { value: "instagram", label: <PlatformName platform="instagram" size={14} /> },
];

/** All, Facebook or Instagram: the chips that narrow a list or a calendar to one platform. */
export default function PlatformChips({ value, onChange }: { value: PlatformFilter; onChange: (value: PlatformFilter) => void }) {
    return <ChipGroup value={value} aria-label="Platform" options={OPTIONS} onChange={onChange} />;
}
