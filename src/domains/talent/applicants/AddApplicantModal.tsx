import { useState } from "react";
import { toApiError } from "@/api/errors";
import PlaceFields from "@/domains/website/WebsitePlaceFields";
import { ErrorMessage } from "@/shared/components/Feedback/ErrorText";
import { toast } from "@/shared/components/Feedback/toast";
import Field from "@/shared/components/Forms/Field";
import Modal from "@/shared/components/Overlays/Modal";
import { useFormErrors } from "@/shared/hooks/useFormErrors";
import Icon from "@/shared/icons/Icon";
import { useAddApplication, type Application } from "../talentApi";

const MAX_CV_BYTES = 10 * 1024 * 1024;
const CV_ACCEPT = ".pdf,.docx,.jpg,.jpeg,.png,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type AddApplicantModalProps = {
    /** The job they are added to; null for the general pool. */
    jobId: number | null;
    jobTitle: string | null;
    onClose: () => void;
    onAdded?: (application: Application) => void;
};

/**
 * Someone whose CV came another way (an email, a referral, an event), kept like anyone who applied: their source is
 * staff, and they get no email. The API checks the file is really a PDF, a Word file or a picture.
 */
export default function AddApplicantModal({ jobId, jobTitle, onClose, onAdded }: AddApplicantModalProps) {
    const add = useAddApplication();
    const errors = useFormErrors();
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [country, setCountry] = useState("");
    const [city, setCity] = useState("");
    const [heardFrom, setHeardFrom] = useState("");
    const [cv, setCv] = useState<File | null>(null);
    const [sent, setSent] = useState(0);
    const server = add.error ? toApiError(add.error).fieldErrors : {};
    const wrong = {
        name: !name.trim() ? "Enter their name." : undefined,
        email: !EMAIL.test(email.trim()) ? "Enter a valid email address." : undefined,
        cv: !cv ? "Choose their CV." : cv.size > MAX_CV_BYTES ? "The CV can be 10 MB at most." : undefined,
    };

    function submit() {
        errors.tried();
        if (wrong.name || wrong.email || wrong.cv || !cv) return;
        setSent(0);
        add.mutate({ person: { jobId, name, email, phone, city, country, heardFrom, cv }, onProgress: setSent }, {
            onSuccess: (created) => {
                toast({ text: `${created.name} was added`, icon: "checkCircle" });
                onAdded?.(created);
                onClose();
            },
        });
    }

    return (
        <Modal size="md" title="Add someone" onClose={onClose} surfaceId="add_applicant"
            sub={`To ${jobTitle ?? "the general applications"}. For a CV that came another way: they get no email.`}
            foot={
                <>
                    <div className="grow">
                        {add.isPending ? <span className="hint">Sending the CV… {Math.round(sent * 100)}%</span>
                            : add.error ? <span className="err" role="alert"><Icon name="alert" /><ErrorMessage error={add.error} /></span> : null}
                    </div>
                    <button type="button" className="btn" onClick={onClose}>Cancel</button>
                    <button type="button" className="btn btn-primary" disabled={add.isPending} onClick={submit}>Add</button>
                </>
            }>
            <div className="stack" style={{ gap: 12 }}>
                <div className="grid g-2">
                    <Field id="add-name" label="Name" required error={errors.show("name", wrong.name) ?? server.name}>
                        <input id="add-name" className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} onBlur={errors.touch("name")} />
                    </Field>
                    <Field id="add-email" label="Email" required error={errors.show("email", wrong.email) ?? server.email}>
                        <input id="add-email" className="input" type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} onBlur={errors.touch("email")} />
                    </Field>
                </div>
                <div className="grid g-2">
                    <Field id="add-phone" label="Phone" error={server.phone}>
                        <input id="add-phone" className="input" type="tel" value={phone} maxLength={30} onChange={(e) => setPhone(e.target.value)} />
                    </Field>
                    <Field id="add-heard" label="Where they came from" error={server.heardFrom} hint="Optional: a referral, an agency, an event.">
                        <input id="add-heard" className="input" value={heardFrom} maxLength={100} onChange={(e) => setHeardFrom(e.target.value)} />
                    </Field>
                </div>
                <PlaceFields idPrefix="add" country={country} city={city} cityOptional optionalCityHint="Optional, like the country: where they live."
                    countryError={server.country} cityError={server.city}
                    onChange={(nextCountry, nextCity) => { setCountry(nextCountry); setCity(nextCity); }} />
                <Field id="add-cv" label="CV" required error={errors.show("cv", wrong.cv) ?? server.cv} hint="A PDF, a Word file (.docx), or a JPEG or PNG picture of it, up to 10 MB.">
                    <input id="add-cv" className="input" type="file" accept={CV_ACCEPT}
                        onChange={(e) => { setCv(e.target.files?.[0] ?? null); errors.touch("cv")(); }} />
                </Field>
            </div>
        </Modal>
    );
}
