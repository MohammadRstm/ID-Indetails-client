import type { LeadStatus } from "./leadsApi";

const DAY_MS = 24 * 60 * 60 * 1000;

/** A form's question key in words: "what_kind_of_project" → "What kind of project". Questions already in words stay. */
export function questionLabel(question: string): string {
    const words = question.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
    return words ? words[0].toUpperCase() + words.slice(1) : question;
}

/** The number WhatsApp's link takes: digits only, with the country code. Null when there are too few digits to dial. */
export function whatsAppNumber(phone: string | null | undefined): string | null {
    const digits = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
    return digits.length >= 7 ? digits : null;
}

/** A lead nobody has handled for over a day: it waits to be called. */
export function isWaiting(status: LeadStatus, sentAt: string, now: Date = new Date()): boolean {
    return status === "new" && now.getTime() - new Date(sentAt).getTime() > DAY_MS;
}

/** The first letters of up to two words of a name, for its avatar. */
export function initialsOf(name: string | null | undefined): string {
    const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
    return parts.slice(0, 2).map((p) => p[0].toUpperCase()).join("") || "?";
}
