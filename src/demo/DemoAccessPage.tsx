import { useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { toApiError } from "@/api/errors";
import { anonymous } from "@/api/http";
import AuthLayout from "@/auth/AuthLayout";
import Field, { FieldError } from "@/shared/components/Forms/Field";
import { useForm } from "@/shared/components/Forms/useForm";
import { DEMO_KEY } from "./useDemo";

const schema = z.object({ code: z.string().trim().min(1, "Type the access code.") });

/** The demo server's door: its access code (set on the server only), then the sign-in page as usual. */
export default function DemoAccessPage() {
    const queryClient = useQueryClient();
    const form = useForm({ code: "" }, schema);
    const [busy, setBusy] = useState(false);

    async function submit(e: FormEvent) {
        e.preventDefault();
        if (!form.validate()) return;
        setBusy(true);
        try {
            await anonymous("post", "/demo/access", { code: form.values.code.trim() });
            await queryClient.invalidateQueries({ queryKey: DEMO_KEY });
        } catch (error) {
            if (toApiError(error).code === "demo_access_code_wrong") form.setErrors({ code: "That isn't the access code." });
            else form.fail(error);
        } finally {
            setBusy(false);
        }
    }

    return (
        <AuthLayout title="Enter the access code" sub="This is a demo of the system. Ask whoever shared the link for its access code.">
            <form className="stack" onSubmit={submit} noValidate>
                <Field id="demo-code" label="Access code" required error={form.error("code")}>
                    <input
                        id="demo-code"
                        className="input mono"
                        type="password"
                        autoComplete="off"
                        autoFocus
                        value={form.values.code}
                        onChange={(e) => form.set("code", e.target.value)}
                        onBlur={form.touch("code")}
                    />
                </Field>
                <FieldError message={form.errors.form} />
                <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>
                    {busy ? "Checking…" : "Continue"}
                </button>
            </form>
        </AuthLayout>
    );
}
