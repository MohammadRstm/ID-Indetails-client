import { useState } from "react";
import { toApiError } from "@/api/errors";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import { FieldError } from "@/shared/components/Forms/Field";
import Modal from "@/shared/components/Overlays/Modal";
import Icon from "@/shared/icons/Icon";
import { PlatformName } from "../PlatformLogo";
import { useTaggedLinks, type TaggedLink } from "./linksApi";

function copy(link: TaggedLink) {
    navigator.clipboard?.writeText(link.url).then(
        () => toast({ text: "Link copied", sub: link.url, icon: "check" }),
        () => toast({ text: link.url, sub: "Copy it by hand - the browser blocked the clipboard", icon: "info" }),
    );
}

/**
 * The links to the company's website that the API tags, so a visit can be traced to its platform and campaign.
 * The window writes no link itself: it shows the API's and copies them.
 */
export default function TaggedLinksWindow({ campaignId, campaignName, onClose }: { campaignId: number | null; campaignName?: string; onClose: () => void }) {
    const [typed, setTyped] = useState("");
    const [path, setPath] = useState("");
    const query = useTaggedLinks(campaignId, path);
    const refused = query.error ? toApiError(query.error).fieldErrors.path : undefined;
    const links = query.data?.links ?? [];
    const platforms = [...new Set(links.map((l) => l.platform))];

    return (
        <Modal title={campaignId == null ? "Link for the bio" : "Link to the website"} onClose={onClose}
            foot={<><div className="grow" /><button type="button" className="btn" onClick={onClose}>Close</button></>}>
            <p className="muted">
                {campaignId == null
                    ? "Use these wherever a link to the website belongs to no campaign, above all in each account's bio. Their visits are counted under the bio."
                    : <>Use these whenever a post of {campaignName ?? "this campaign"} sends people to the website. Their visits are counted under this campaign.</>}
                {" "}An untagged link's visits can't be told apart.
            </p>
            <form className="field" onSubmit={(e) => { e.preventDefault(); setPath(typed.trim()); }}>
                <label className="label" htmlFor="tagged-link-path">Page of the website</label>
                <div className="row">
                    <input id="tagged-link-path" className="input grow" value={typed} placeholder="/ (the home page)" maxLength={200}
                        aria-invalid={refused ? true : undefined} onChange={(e) => setTyped(e.target.value)} />
                    <button type="submit" className="btn">Show its links</button>
                </div>
                <div className="hint">The part after the website's address, like /projects. Leave it empty for the home page.</div>
                <FieldError message={refused} />
            </form>
            {query.isError && !refused ? <LoadError error={query.error} retry={() => query.refetch()} what="the links" />
                : !query.data ? <SkeletonLines lines={4} />
                    : (
                        <div className="tagged-links" aria-busy={query.isFetching || undefined}>
                            {platforms.map((platform) => (
                                <section key={platform} aria-label={platform === "instagram" ? "Instagram" : "Facebook"}>
                                    <h3><PlatformName platform={platform} size={14} /></h3>
                                    {links.filter((l) => l.platform === platform).map((link) => (
                                        <div key={String(link.paid)} className="tagged-link">
                                            <div className="grow" style={{ minWidth: 0 }}>
                                                <div className="tagged-link-kind">{link.paid ? "For a paid ad" : "For a post, a story or the bio"}</div>
                                                <code>{link.url}</code>
                                            </div>
                                            <button type="button" className="btn btn-sm" onClick={() => copy(link)}
                                                aria-label={`Copy the ${platform === "instagram" ? "Instagram" : "Facebook"} link ${link.paid ? "for a paid ad" : "for a post"}`}>
                                                <Icon name="external" />Copy
                                            </button>
                                        </div>
                                    ))}
                                </section>
                            ))}
                            <p className="muted">A link in an Instagram caption can't be tapped: put it in the bio or on a story, and say “link in bio” in the caption.</p>
                        </div>
                    )}
        </Modal>
    );
}
