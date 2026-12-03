import { useState } from "react";
import { toApiError } from "@/api/errors";
import { loadFailed } from "@/api/queryState";
import { P } from "@/app/permissions/codes";
import { usePermissions } from "@/app/permissions/usePermissions";
import { OnlyFor } from "@/domains/shared/settings/SettingBits";
import { notSaved, saved } from "@/domains/shared/settings/settingsToasts";
import { SkeletonLines } from "@/shared/components/Feedback/Skeleton";
import LoadError from "@/shared/components/Feedback/LoadError";
import { FieldError } from "@/shared/components/Forms/Field";
import { SwitchRow, Toggle } from "@/shared/components/Forms/Filters";
import NumberField from "@/shared/components/Forms/NumberField";
import { RETENTION_DAYS, useSaveSocialSettings, useSocialSettings, type SocialSettings } from "./socialApi";

/** Settings → Media storage: whether originals are kept, and for how long media is kept (any social media permission to look, social:publish to change). */
export default function MediaStorageSettings() {
    const query = useSocialSettings();
    const settings = query.data;
    return (
        <div className="panel">
            <div className="panel-head"><div><div className="panel-title">Media storage</div></div></div>
            <div className="panel-body">
                {settings ? <Media settings={settings} />
                    : loadFailed(query) ? <LoadError error={query.error} retry={() => query.refetch()} what="the media settings" /> : <SkeletonLines lines={4} />}
            </div>
        </div>
    );
}

function Media({ settings: s }: { settings: SocialSettings }) {
    const canEdit = usePermissions().has(P.SOCIAL_PUBLISH);
    const save = useSaveSocialSettings();
    const [days, setDays] = useState(String(s.retentionDays));
    const typed = Number(days);
    // the API's own range, from its answer: whole days only
    const problem = days === "" || !Number.isInteger(typed) || typed < s.minRetentionDays || typed > s.maxRetentionDays
        ? `Media can be kept from ${s.minRetentionDays} to ${s.maxRetentionDays} days.` : undefined;
    const changed = typed !== s.retentionDays;
    // the API's refusal, when it says something the form didn't
    const refused = save.error != null ? toApiError(save.error).fieldErrors.retentionDays : undefined;

    const keepOriginals = (on: boolean) => save.mutate({ keepOriginals: on, retentionDays: s.retentionDays }, { onSuccess: saved(), onError: notSaved });
    const saveDays = () => {
        if (problem || !changed) return;
        save.mutate({ keepOriginals: s.keepOriginals, retentionDays: typed }, { onSuccess: saved("Retention saved", "Applies straight away") });
    };

    return (
        <>
            {!canEdit && <p className="hint" style={{ marginBottom: 8 }}>Only someone who can publish to social media can change these.</p>}
            <SwitchRow title="Keep originals"
                description={<>Also keep each picture and video exactly as it was uploaded, at full quality. With this off, only a working copy is kept.{!canEdit && <OnlyFor who="someone who can publish" />}</>}
                control={<Toggle label="Keep originals" checked={s.keepOriginals} disabled={!canEdit || save.isPending} onChange={keepOriginals} />} />
            <div className="field mt-s">
                <label className="label" htmlFor="s-retention-days">Keep media for</label>
                <div className="row" style={{ gap: 8 }}>
                    <div style={{ width: 110 }}>
                        <NumberField id="s-retention-days" shape={RETENTION_DAYS} value={days} disabled={!canEdit} onChange={setDays}
                            onKeyDown={(e) => { if (e.key === "Enter") saveDays(); }} />
                    </div>
                    <span className="muted">days</span>
                    {canEdit && changed && (
                        <>
                            <button className="btn btn-sm" onClick={() => setDays(String(s.retentionDays))}>Cancel</button>
                            <button className="btn btn-sm btn-primary" disabled={save.isPending || !!problem} onClick={saveDays}>Save</button>
                        </>
                    )}
                </div>
                {canEdit && (problem || refused) ? <FieldError message={problem ?? refused} />
                    : <div className="hint">Pictures and videos are deleted from storage this many days after their post was published, or after they were uploaded if they were never used. The post itself stays.</div>}
            </div>
        </>
    );
}
