import { useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/api/errors";
import LoadError from "@/shared/components/Feedback/LoadError";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import Icon from "@/shared/icons/Icon";
import { downloadCv, useCv, type Application } from "../talentApi";

const isPdf = (type: string) => type === "application/pdf";
const isPicture = (type: string) => type.startsWith("image/");
const sizeOf = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * The CV beside the person's answers: a PDF or a picture shown in the window, read through a link that lasts five
 * minutes and kept only while the window is open; a Word file can't be shown here, so it is downloaded.
 */
export default function CvViewer({ application }: { application: Pick<Application, "id" | "name" | "cvName" | "cvType" | "cvSize"> }) {
    const shown = isPdf(application.cvType) || isPicture(application.cvType);
    const cv = useCv(application.id, shown);
    const address = useMemo(() => (cv.data ? URL.createObjectURL(cv.data) : null), [cv.data]);
    useEffect(() => () => { if (address) URL.revokeObjectURL(address); }, [address]);
    const [downloading, setDownloading] = useState(false);
    const [failed, setFailed] = useState<string | null>(null);

    async function download() {
        setDownloading(true);
        setFailed(null);
        try {
            await downloadCv(application.id);
        } catch (error) {
            setFailed(errorMessage(error));
        } finally {
            setDownloading(false);
        }
    }

    const about = (
        <div className="row sec" style={{ gap: 8, fontSize: 12, marginBottom: 6 }}>
            <Icon name="file" />
            <span className="grow" style={{ overflowWrap: "anywhere" }}>{application.cvName} · {sizeOf(application.cvSize)}</span>
            {address && <a className="link nowrap" href={address} target="_blank" rel="noopener noreferrer"><Icon name="external" />Open in a new tab</a>}
        </div>
    );

    if (!shown) {
        return (
            <div>
                {about}
                <div className="talent-cv-empty panel">
                    <p className="sec">A Word file can't be shown here.</p>
                    <button type="button" className="btn" disabled={downloading} onClick={download}><Icon name="download" />Download the CV</button>
                    {failed && <span className="err" role="alert"><Icon name="alert" />{failed}</span>}
                </div>
            </div>
        );
    }

    return (
        <div>
            {about}
            {cv.isError ? <div className="talent-cv-empty panel"><LoadError error={cv.error} retry={() => cv.refetch()} what="the CV" /></div>
                : !address ? <div className="talent-cv-empty panel"><SkeletonLines lines={4} /></div>
                    : isPdf(application.cvType) ? <iframe className="talent-cv" src={address} title={`${application.name}'s CV`} />
                        : <img className="talent-cv" src={address} alt={`${application.name}'s CV`} />}
        </div>
    );
}
