import { useState } from "react";
import { fmtDayDate } from "@/shared/format/time";
import Icon from "@/shared/icons/Icon";
import { useIdeas } from "../campaigns/campaignsApi";

/**
 * A quiet line above the calendar of what could be posted about: the website's projects nobody has planned posts for,
 * and the company holidays coming up. Hidden while there is nothing to say, and when it can't be loaded: it is only a hint.
 */
export default function IdeasStrip() {
    const ideas = useIdeas().data;
    const [open, setOpen] = useState(true);
    if (!ideas || (ideas.websiteProjects.length === 0 && ideas.holidays.length === 0)) return null;

    return (
        <section className="post-strip" aria-label="Ideas for posts" style={{ alignItems: "flex-start" }}>
            <Icon name="compass" />
            <div className="grow" style={{ display: open ? "grid" : "none", gap: 4 }}>
                {ideas.websiteProjects.length > 0 && (
                    <div><strong>Not planned yet:</strong> {ideas.websiteProjects.map((p) => p.title).join(", ")}</div>
                )}
                {ideas.holidays.length > 0 && (
                    <div><strong>Coming up:</strong> {ideas.holidays.map((h) => `${h.name}, ${fmtDayDate(h.day)}`).join("; ")}</div>
                )}
            </div>
            {!open && <span className="grow">Ideas for posts</span>}
            <button type="button" className="btn btn-sm btn-quiet" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide" : "Show"}</button>
        </section>
    );
}
