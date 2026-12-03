import { useState } from "react";
import { loadFailed } from "@/api/queryState";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import Empty from "@/shared/components/Feedback/Empty";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import Modal from "@/shared/components/Overlays/Modal";
import { plural } from "@/shared/format/labels";
import Icon from "@/shared/icons/Icon";
import { Thumb } from "@/domains/website/WebsitePictures";
import { IMPORT_LIMIT, useImportWebsitePictures, useWebsitePictures, type WebsitePicture } from "./libraryApi";

const KIND: Record<string, string> = { card: "Card picture", page: "Page picture", gallery: "Gallery picture", concept: "Concept picture" };

const labelOf = (title: string, picture: WebsitePicture) => `${title}: ${picture.alt || KIND[picture.kind] || "Picture"}`;

/**
 * The pictures of the website's published projects, to bring into the library (social:manage). One already there is
 * ticked and can't be chosen again; at most 50 are brought in at a time.
 */
export default function WebsitePicturesWindow({ onClose }: { onClose: () => void }) {
    const query = useWebsitePictures();
    const bring = useImportWebsitePictures();
    const [chosen, setChosen] = useState<number[]>([]);
    const projects = query.data;
    const full = chosen.length >= IMPORT_LIMIT;

    const toggle = (fileId: number) => setChosen((now) => now.includes(fileId) ? now.filter((id) => id !== fileId) : [...now, fileId]);

    function submit() {
        bring.mutate(chosen, {
            onSuccess: (added) => {
                toast({ text: `${plural(added.length, "picture")} brought in`, icon: "checkCircle" });
                onClose();
            },
        });
    }

    return (
        <Modal title="Website pictures" sub="Choose pictures from the website's published projects to use in posts." size="lg" onClose={onClose}
            foot={
                <>
                    <div className="grow">
                        {bring.error != null ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={bring.error} /></span>
                            : full ? <span className="muted">You can bring in at most {IMPORT_LIMIT} pictures at a time.</span> : null}
                    </div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={chosen.length === 0 || bring.isPending} onClick={submit}>
                        Bring in {plural(chosen.length, "picture")}
                    </button>
                </>
            }>
            {projects ? (
                projects.length === 0 ? (
                    <Empty art="projects" title="No website project is published" text="Pictures of the website's projects show here once a project is published." />
                ) : (
                    <div className="lib-pick-list">
                        {projects.map((project) => (
                            <section key={project.websiteProjectId} className="lib-pick-project" aria-label={project.title}>
                                <h3 className="lib-pick-title">{project.title}</h3>
                                <ul className="lib-pick-grid">
                                    {project.pictures.map((picture) => {
                                        const ticked = picture.imported || chosen.includes(picture.fileId);
                                        const blocked = !picture.imported && !ticked && full;
                                        return (
                                            <li key={picture.fileId} className="lib-pick">
                                                <label className="lib-pick-label">
                                                    <Thumb fileId={picture.fileId} width={120} ratio={4 / 3} alt="" />
                                                    <span className="lib-pick-row">
                                                        <input type="checkbox" checked={ticked} disabled={picture.imported || blocked} aria-label={labelOf(project.title, picture)}
                                                            onChange={() => toggle(picture.fileId)} />
                                                        <span className="muted">{KIND[picture.kind] ?? "Picture"}</span>
                                                    </span>
                                                    {picture.imported && <span className="badge">In the library</span>}
                                                </label>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </section>
                        ))}
                    </div>
                )
            ) : loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the website's pictures" /> : <SkeletonLines lines={6} />}
        </Modal>
    );
}
