import { notYet, type AreaTargets } from "./kit";

/** Design's own windows and records: time off, departments, planned hours, a contributor, the BOA, a work entry, a requirement, a meeting, a variation order. */
export const DESIGN_TARGETS = {
    surfaces: {
        request_time_off: notYet,
        department_shares: notYet,
        departments_history: notYet,
        plan_hours: notYet,
        department_cost: notYet,
        project_contributor: notYet,
        boa_entry: notYet,
        // a Design project file's name, on its files tab
        rename_project_file: notYet,
    },
    records: {
        work_entry: notYet,
        requirement: notYet,
        meeting: notYet,
        design_vo: notYet,
    },
} satisfies AreaTargets;
