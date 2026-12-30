import { describe, expect, it } from "vitest";
import { permissionsOf } from "@/app/permissions/permissions";
import type { CurrentUser } from "@/api/types";
import { personas } from "@/test/personas";
import { targetOf } from "./openLink";

const open = (query: string, user: CurrentUser) => targetOf(new URLSearchParams(query), permissionsOf(user));

describe("a link from Claude or ChatGPT", () => {
    it("opens a record, a page or a form by its name and id, as Proton would", () => {
        const { superAdmin } = personas;
        expect(open("type=open_project&id=2&domain=design&section=requirements", superAdmin)).toEqual({ path: "/design/projects/2?tab=requirements" });
        expect(open("type=open_client&id=5&domain=execution", superAdmin)).toEqual({ path: "/execution/clients/5" });
        expect(open("type=open_page&page=salaries&year=2026&month=12", superAdmin)).toEqual({ path: "/company/salaries?month=2026-12" });
        expect(open("type=open_surface&surface=new_project&domain=design", superAdmin)).toEqual({ path: "/design/projects?new=1" });
    });

    it("opens the log work window on the person's own first Design page, with the day it names", () => {
        expect(open("type=open_surface&surface=log_work&domain=design&day=2026-12-29", personas.designEmployee))
            .toEqual({ path: "/design/log-hours", logWork: { date: "2026-12-29" } });
    });

    it("opens Contact the developer as the section of the person's Settings", () => {
        expect(open("type=open_surface&surface=report_bug", personas.superAdmin)?.path).toMatch(/^\/company\/settings\?section=contact/);
        expect(open("type=open_surface&surface=report_bug", personas.designAdmin)).toEqual({ path: "/design/settings?section=contact" });
        expect(open("type=open_surface&surface=report_bug", personas.websiteAdmin)).toEqual({ path: "/website/settings?section=contact" });
    });

    it("leads nowhere the person couldn't go themselves", () => {
        expect(open("type=open_page&page=salaries", personas.designAdmin)).toBeNull();
        expect(open("type=open_project&id=2&domain=execution", personas.designAdmin)).toBeNull();
    });

    it("only opens things: it changes no setting, fills in no form, and an address made by hand gives nothing", () => {
        const { superAdmin } = personas;
        expect(open("type=set_preference&theme=dark", superAdmin)).toBeNull();
        expect(open("type=refresh", superAdmin)).toBeNull();
        expect(open("type=fill_form&fill=x", superAdmin)).toBeNull();
        expect(open("type=open_project&id=2x&domain=design", superAdmin)).toBeNull();
        expect(open("type=open_page&page=https://example.com", superAdmin)).toBeNull();
        expect(open("", superAdmin)).toBeNull();
    });
});
