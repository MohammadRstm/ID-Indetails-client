import { useState } from "react";
import { loadFailed } from "@/api/queryState";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import Empty from "@/shared/components/Feedback/Empty";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import { toast } from "@/shared/components/Feedback/toast";
import { SearchInput } from "@/shared/components/Forms/Filters";
import Modal from "@/shared/components/Overlays/Modal";
import useDebounce from "@/shared/hooks/useDebounce";
import { fmtBytes } from "@/shared/format/bytes";
import { plural } from "@/shared/format/labels";
import Icon from "@/shared/icons/Icon";
import { useProjects, type ProjectSummary } from "@/domains/shared/projects/projectsApi";
import { PROJECT_IMPORT_LIMIT, useImportProjectPictures, useProjectPictures } from "./libraryApi";

/**
 * Pictures of a Design project's files, to bring into the library (social:manage, for someone who sees Design). First a
 * project is chosen from Design's own projects; then its pictures are ticked. One already in the library is marked and
 * can't be chosen again; at most 30 are brought in at a time. The API says who may open a project's files.
 */
export default function ProjectPicturesWindow({ onClose }: { onClose: () => void }) {
    const [project, setProject] = useState<ProjectSummary | null>(null);
    return project
        ? <Pictures project={project} onBack={() => setProject(null)} onClose={onClose} />
        : <ChooseProject onChoose={setProject} onClose={onClose} />;
}

function ChooseProject({ onChoose, onClose }: { onChoose: (project: ProjectSummary) => void; onClose: () => void }) {
    const [typed, setTyped] = useState("");
    const search = useDebounce({ debounceTimeMs: 300, value: typed.trim() });
    const query = useProjects({ domain: "design", search, pageSize: 20 });
    const items = query.data?.items ?? [];

    return (
        <Modal title="Project pictures" sub="Choose the Design project whose pictures you want to use in posts." size="lg" onClose={onClose}
            foot={<><span className="grow" /><button type="button" className="btn" onClick={onClose}>Cancel</button></>}>
            <div className="filters">
                <SearchInput value={typed} onChange={setTyped} placeholder="Search projects" aria-label="Search projects" width={260} autoFocus />
            </div>
            {loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the projects" />
                : !query.data ? <SkeletonLines lines={5} />
                    : items.length === 0 ? <Empty art="search" title="No project matches" text="Try another name or code." />
                        : (
                            <ul className="post-list" aria-label="Projects">
                                {items.map((p) => (
                                    <li key={p.id}>
                                        <button type="button" className="post-row" style={{ width: "100%", textAlign: "start", background: "none", border: 0, borderTop: "1px solid var(--line)", cursor: "pointer" }}
                                            aria-label={`Choose ${p.title}`} onClick={() => onChoose(p)}>
                                            <span className="post-main"><span className="post-text"><strong>{p.title}</strong></span><span className="post-meta muted">{p.code}</span></span>
                                            <Icon name="chevronRight" />
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
        </Modal>
    );
}

function Pictures({ project, onBack, onClose }: { project: ProjectSummary; onBack: () => void; onClose: () => void }) {
    const query = useProjectPictures(project.id);
    const bring = useImportProjectPictures();
    const [chosen, setChosen] = useState<number[]>([]);
    const data = query.data;
    const full = chosen.length >= PROJECT_IMPORT_LIMIT;
    const offered = data?.pictures.filter((p) => !p.inLibrary) ?? [];

    const toggle = (itemId: number) => setChosen((now) => now.includes(itemId) ? now.filter((id) => id !== itemId) : [...now, itemId]);

    function submit() {
        bring.mutate({ projectId: project.id, itemIds: chosen }, {
            onSuccess: (added) => {
                toast({ text: `${plural(added.length, "picture")} brought in`, sub: project.title, icon: "checkCircle" });
                onClose();
            },
        });
    }

    return (
        <Modal title={project.title} sub="Project pictures: tick the ones to use in posts." size="lg" onClose={onClose}
            foot={
                <>
                    <button type="button" className="btn" onClick={onBack}><Icon name="chevronLeft" />Choose another project</button>
                    <div className="grow">
                        {bring.error != null ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={bring.error} /></span>
                            : full ? <span className="muted">You can bring in at most {PROJECT_IMPORT_LIMIT} pictures at a time.</span> : null}
                    </div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={chosen.length === 0 || bring.isPending} onClick={submit}>
                        Bring in {plural(chosen.length, "picture")}
                    </button>
                </>
            }>
            {data ? (
                <>
                    {data.pictures.length === 0 ? (
                        <Empty art="projects" title="No pictures to bring in" text="This project's files have no JPEG, PNG or WebP pictures." />
                    ) : (
                        <ul className="lib-pick-grid" aria-label="Pictures of the project">
                            {data.pictures.map((picture) => {
                                const ticked = picture.inLibrary || chosen.includes(picture.itemId);
                                const blocked = !picture.inLibrary && !ticked && full;
                                return (
                                    <li key={picture.itemId} className="lib-pick">
                                        <label className="lib-pick-label">
                                            {picture.previewUrl
                                                ? <img src={picture.previewUrl} alt="" loading="lazy" style={{ width: 120, height: 90, objectFit: "cover", borderRadius: 6, background: "var(--line)" }} />
                                                : <span className="lib-thumb" aria-hidden="true" style={{ width: 120, height: 90 }}><Icon name="file" /></span>}
                                            <span className="lib-pick-row">
                                                <input type="checkbox" checked={ticked} disabled={picture.inLibrary || blocked} aria-label={picture.title}
                                                    onChange={() => toggle(picture.itemId)} />
                                                <span className="muted trunc" title={picture.fileName}>{picture.title}</span>
                                            </span>
                                            <span className="muted">{fmtBytes(picture.sizeBytes)}</span>
                                            {picture.inLibrary && <span className="badge">In the library</span>}
                                        </label>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {data.pictures.length > 0 && offered.length === 0 && <p className="muted">All of this project's pictures are in the library already.</p>}
                    {data.others > 0 && (
                        <p className="muted">{data.others === 1 ? "1 other file" : `${data.others} other files`} in this project can't be brought in: the library takes JPEG, PNG and WebP pictures.</p>
                    )}
                </>
            ) : loadFailed(query) ? (
                <div className="err" role="alert"><Icon name="alert" /><ErrorMessage error={query.error} /></div>
            ) : <SkeletonLines lines={6} />}
        </Modal>
    );
}
