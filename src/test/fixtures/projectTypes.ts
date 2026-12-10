import { http, HttpResponse } from "msw";
import type { Schemas } from "@/api/types";

/** The company's project types a project can be given (the seeded ones). */
export const projectTypes = [
    "Villa", "Apartment building", "Apartment", "Commercial", "Hospitality", "Interior", "Landscape", "Renovation", "Other",
].map((name, i) => ({ id: i + 1, name, position: i + 1, archived: false, inUse: i < 2 })) as Schemas["ProjectTypeResponse"][];

/** What the project form asks for. */
export const projectTypesHandler = http.get("/api/project-types", () => HttpResponse.json(projectTypes));
