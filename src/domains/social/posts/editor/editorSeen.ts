import type { ComponentProps } from "react";
import type EditorCanvas from "./EditorCanvas";

/** What the stand-in for the editor was last given, so a test can see how the editor was started. */
export const seen: { props: ComponentProps<typeof EditorCanvas> | null } = { props: null };
