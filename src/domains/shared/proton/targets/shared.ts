import { notYet, type AreaTargets } from "./kit";

/** What every area has: the person's own profile, chat groups and a project file's name. */
export const SHARED_TARGETS = {
    surfaces: {
        edit_my_profile: notYet,
        new_chat_group: notYet,
        all_chat_groups: notYet,
        manage_chat_group: notYet,
        rename_project_file: notYet,
    },
    records: {
    },
} satisfies AreaTargets;
