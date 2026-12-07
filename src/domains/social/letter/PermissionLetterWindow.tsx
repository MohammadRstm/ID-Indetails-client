import { useState } from "react";
import { toApiError } from "@/api/errors";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import AutoGrowTextarea from "@/shared/components/Forms/AutoGrowTextarea";
import CharCount from "@/shared/components/Forms/CharCount";
import DateInput from "@/shared/components/Forms/DateInput";
import { FieldError } from "@/shared/components/Forms/Field";
import Modal from "@/shared/components/Overlays/Modal";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { PlatformName } from "../PlatformLogo";
import type { Platform } from "../posts/postsApi";
import { LETTER_LIMITS, useDownloadPermissionLetter, useSendPermissionLetter, type PermissionLetter } from "./letterApi";

const PLATFORMS: Platform[] = ["facebook", "instagram"];
type Field = "clientName" | "projectTitle" | "whatIsShared" | "platforms" | "credit" | "to" | "message";

/**
 * The permission letter (social:manage): asks a client whether their project may be shown on the company's social
 * media. Everything on it is typed here, and nothing waits for the answer. It is downloaded as a PDF or emailed to the
 * client; the API keeps nothing of it.
 */
export default function PermissionLetterWindow({ project = "", onClose }: {
    /** The project's title, when the letter is opened from a campaign about one. */
    project?: string;
    onClose: () => void;
}) {
    const download = useDownloadPermissionLetter();
    const send = useSendPermissionLetter();
    const errors = useFormErrors();
    const [clientName, setClientName] = useState("");
    const [projectTitle, setProjectTitle] = useState(project);
    const [whatIsShared, setWhatIsShared] = useState("");
    const [platforms, setPlatforms] = useState<Platform[]>(PLATFORMS);
    const [credit, setCredit] = useState("");
    const [replyBy, setReplyBy] = useState("");
    const [emailing, setEmailing] = useState(false);
    const [to, setTo] = useState("");
    const [message, setMessage] = useState("");

    const tooLong = (value: string, max: number, what: string) => (value.length > max ? `${what} can be at most ${max} characters.` : undefined);
    const problems: Record<Field, string | undefined> = {
        clientName: clientName.trim() === "" ? "Enter who the letter is to." : tooLong(clientName, LETTER_LIMITS.clientName, "The name"),
        projectTitle: projectTitle.trim() === "" ? "Enter the project's name." : tooLong(projectTitle, LETTER_LIMITS.projectTitle, "The project"),
        whatIsShared: whatIsShared.trim() === "" ? "Say what would be shared." : tooLong(whatIsShared, LETTER_LIMITS.whatIsShared, "This"),
        platforms: platforms.length === 0 ? "Choose where it would be shown." : undefined,
        credit: tooLong(credit, LETTER_LIMITS.credit, "This"),
        to: emailing && to.trim() === "" ? "Enter the client's email." : undefined,
        message: tooLong(message, LETTER_LIMITS.message, "This"),
    };
    const letterReady = !(problems.clientName || problems.projectTitle || problems.whatIsShared || problems.platforms || problems.credit);
    const emailReady = letterReady && !problems.to && !problems.message && to.trim() !== "";

    // the API's refusals, under their fields; on the send, the letter's own fields may come back as "letter.clientName"
    const failed = send.error ?? download.error;
    const refused = failed != null ? toApiError(failed).fieldErrors : {};
    const refusal = (field: Field) => refused[field] ?? refused[`letter.${field}`] ?? refused[`letter.${field.charAt(0).toUpperCase()}${field.slice(1)}`];
    const shown = (field: Field) => errors.show(field, problems[field]) ?? refusal(field);
    const refusedByField = (Object.keys(problems) as Field[]).some((f) => refusal(f));
    const edited = () => { if (download.error) download.reset(); if (send.error) send.reset(); };

    const letter = (): PermissionLetter => ({
        clientName, projectTitle, whatIsShared,
        platforms: PLATFORMS.filter((p) => platforms.includes(p)),
        credit: credit.trim() === "" ? null : credit,
        replyBy: replyBy || null,
    });
    const busy = download.isPending || send.isPending;

    function save() {
        if (!letterReady) return errors.tried();
        send.reset();
        download.mutate(letter(), { onSuccess: () => toast({ text: "Letter downloaded", sub: projectTitle.trim(), icon: "checkCircle" }) });
    }
    function email() {
        if (!emailReady) return errors.tried();
        download.reset();
        send.mutate({ letter: letter(), to, message: message.trim() === "" ? null : message }, {
            onSuccess: () => {
                toast({ text: "Letter sent", sub: to.trim(), icon: "send" });
                onClose();
            },
        });
    }
    const toggle = (platform: Platform, on: boolean) => { errors.touch("platforms")(); setPlatforms(on ? [...platforms, platform] : platforms.filter((p) => p !== platform)); edited(); };

    return (
        <Modal title="Permission letter" onClose={onClose}
            sub="A letter asking a client whether their project may be shown on the company's social media. Nothing waits for their answer: no post is held because of it."
            foot={
                <>
                    <div className="grow">{failed != null && !refusedByField && <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={failed} /></span>}</div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    {emailing ? (
                        <button type="button" className="btn btn-primary" disabled={!emailReady || busy} onClick={email}><Icon name="send" />Send</button>
                    ) : (
                        <button type="button" className="btn" disabled={!letterReady || busy} onClick={() => setEmailing(true)}><Icon name="mail" />Email it</button>
                    )}
                    <button type="button" className={emailing ? "btn" : "btn btn-primary"} disabled={!letterReady || busy} onClick={save}><Icon name="download" />Download PDF</button>
                </>
            }>
            <div className="post-form">
                <div className="field">
                    <label className="label required" htmlFor="letter-client">To</label>
                    <input id="letter-client" className="input" value={clientName} autoComplete="off" placeholder="The client's name, as it should read"
                        onChange={(e) => { setClientName(e.target.value); edited(); }} onBlur={errors.touch("clientName")} />
                    <CharCount length={clientName.length} max={LETTER_LIMITS.clientName} />
                    <FieldError message={shown("clientName")} />
                </div>
                <div className="field">
                    <label className="label required" htmlFor="letter-project">Project</label>
                    <input id="letter-project" className="input" value={projectTitle} autoComplete="off"
                        onChange={(e) => { setProjectTitle(e.target.value); edited(); }} onBlur={errors.touch("projectTitle")} />
                    <CharCount length={projectTitle.length} max={LETTER_LIMITS.projectTitle} />
                    <FieldError message={shown("projectTitle")} />
                </div>
                <div className="field">
                    <label className="label required" htmlFor="letter-shared">What we would share</label>
                    <AutoGrowTextarea id="letter-shared" className="textarea" minRows={3} maxRows={10} value={whatIsShared}
                        placeholder="e.g. photographs of the finished house and a short description of its design"
                        onChange={(e) => { setWhatIsShared(e.target.value); edited(); }} onBlur={errors.touch("whatIsShared")} />
                    <CharCount length={whatIsShared.length} max={LETTER_LIMITS.whatIsShared} />
                    <FieldError message={shown("whatIsShared")} />
                </div>
                <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                    <legend className="label required">Where</legend>
                    <div className="row wrap" style={{ gap: 16 }}>
                        {PLATFORMS.map((p) => (
                            <label key={p} className="post-tick">
                                <input type="checkbox" checked={platforms.includes(p)} onChange={(e) => toggle(p, e.target.checked)} />
                                <PlatformName platform={p} />
                            </label>
                        ))}
                    </div>
                    <FieldError message={shown("platforms")} />
                </fieldset>
                <div className="field">
                    <label className="label" htmlFor="letter-credit">How we would name them</label>
                    <input id="letter-credit" className="input" value={credit} autoComplete="off" placeholder="e.g. Villa owned by the Rizk family"
                        onChange={(e) => { setCredit(e.target.value); edited(); }} onBlur={errors.touch("credit")} />
                    <CharCount length={credit.length} max={LETTER_LIMITS.credit} />
                    <div className="hint">Optional. Left empty, the letter says the client won't be named.</div>
                    <FieldError message={shown("credit")} />
                </div>
                <div className="field">
                    <label className="label" htmlFor="letter-reply">Answer hoped for by</label>
                    <div style={{ maxWidth: 180 }}><DateInput id="letter-reply" value={replyBy} onChange={(day) => { setReplyBy(day); edited(); }} /></div>
                    <div className="hint">Optional.</div>
                </div>
                {emailing && (
                    <>
                        <div className="field">
                            <label className="label required" htmlFor="letter-to">Client's email</label>
                            <input id="letter-to" className="input" type="email" value={to} autoComplete="off" placeholder="name@company.com"
                                onChange={(e) => { setTo(e.target.value); edited(); }} onBlur={errors.touch("to")} />
                            <FieldError message={shown("to")} />
                        </div>
                        <div className="field">
                            <label className="label" htmlFor="letter-message">A few words of your own</label>
                            <AutoGrowTextarea id="letter-message" className="textarea" minRows={3} maxRows={8} value={message} placeholder="Optional. Shown before the letter's text."
                                onChange={(e) => { setMessage(e.target.value); edited(); }} onBlur={errors.touch("message")} />
                            <CharCount length={message.length} max={LETTER_LIMITS.message} />
                            <FieldError message={shown("message")} />
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}
