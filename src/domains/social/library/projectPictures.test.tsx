import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { P } from "@/app/permissions/codes";
import { personas, withPermissions } from "@/test/personas";
import { renderApp } from "@/test/renderApp";
import { PROJECT_IMPORT_LIMIT, type ProjectPicture, type ProjectPictures } from "./libraryApi";
import { assetOf, assetsPath, libraryOf, liveLibrary, servedLibrary } from "./libraryTestKit";

const boss = personas.superAdmin;
const maya = personas.socialAdmin;

const projectOf = (id: number, title: string, code: string) => ({ id, title, code });
const projects = [projectOf(40, "Tower Hamra", "DES-040"), projectOf(41, "Villa Rizk", "DES-041")];

/** The projects Design lists, answering what was searched for and keeping each query. */
function servedProjects() {
    const asked: URLSearchParams[] = [];
    const handler = http.get("/api/projects", ({ request }) => {
        const query = new URL(request.url).searchParams;
        asked.push(query);
        const search = query.get("search")?.toLowerCase();
        const items = projects.filter((p) => !search || p.title.toLowerCase().includes(search));
        return HttpResponse.json({ items, page: 1, pageSize: 20, totalCount: items.length });
    });
    return { asked, handler };
}

const pictureOf = (itemId: number, title: string, change: Partial<ProjectPicture> = {}): ProjectPicture => ({
    itemId, title, fileName: `${title}.jpg`, sizeBytes: 2_000_000, previewUrl: `/api/content-store/previews/${itemId}`, inLibrary: false, ...change,
});
const picturesOf = (list: ProjectPicture[], others = 0): ProjectPictures => ({ projectId: 40, pictures: list, others });
const servedPictures = (answer: ProjectPictures | { status: number; message: string }) =>
    http.get(`${assetsPath}/project-pictures/:projectId`, () => "status" in answer
        ? HttpResponse.json({ type: "forbidden", code: "forbidden", message: answer.message }, { status: answer.status })
        : HttpResponse.json(answer));

/** Chooses the project in the open window; the window then holds that project's pictures. */
async function choose(user: ReturnType<typeof userEvent.setup>, window: HTMLElement, title: string) {
    await user.click(await within(window).findByRole("button", { name: `Choose ${title}` }));
    return screen.findByRole("dialog", { name: title });
}

async function openWindow() {
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Project pictures" }));
    return { user, window: await screen.findByRole("dialog", { name: "Project pictures" }) };
}

describe("project pictures", () => {
    it("is offered to someone who sees Design and manages social media, and not to social media's own staff", async () => {
        const first = renderApp("/social/library", boss, servedLibrary(libraryOf([])), servedProjects().handler);
        expect(await screen.findByRole("button", { name: "Project pictures" })).toBeInTheDocument();
        first.unmount();

        // social media's staff don't see Design
        renderApp("/social/library", maya, servedLibrary(libraryOf([])));
        expect(await screen.findByRole("button", { name: "Website pictures" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Project pictures" })).toBeNull();
    });

    it("isn't offered to someone who sees Design but may not manage social media", async () => {
        const looker = withPermissions(boss, { revoke: [P.SOCIAL_MANAGE] });
        renderApp("/social/library", looker, servedLibrary(libraryOf([], { canManage: false })));
        expect(await screen.findByRole("button", { name: "Open Lobby" }).catch(() => null)).toBeNull();
        await screen.findByText("No pictures yet");
        expect(screen.queryByRole("button", { name: "Project pictures" })).toBeNull();
    });

    it("chooses a project from Design's own, searching them by name", async () => {
        const list = servedProjects();
        renderApp("/social/library", boss, servedLibrary(libraryOf([])), list.handler, servedPictures(picturesOf([])));
        const { user, window } = await openWindow();
        expect(await within(window).findByRole("button", { name: "Choose Tower Hamra" })).toBeInTheDocument();
        expect(within(window).getByRole("button", { name: "Choose Villa Rizk" })).toBeInTheDocument();
        expect(list.asked[0].get("domain")).toBe("design");

        await user.type(within(window).getByLabelText("Search projects"), "rizk");
        await waitFor(() => expect(within(window).queryByRole("button", { name: "Choose Tower Hamra" })).toBeNull());
        expect(within(window).getByRole("button", { name: "Choose Villa Rizk" })).toBeInTheDocument();
        await user.clear(within(window).getByLabelText("Search projects"));
        await user.type(within(window).getByLabelText("Search projects"), "zzz");
        expect(await within(window).findByText("No project matches")).toBeInTheDocument();
    });

    it("shows the project's pictures with previews, marks the ones already in the library, and says how many other files it has", async () => {
        renderApp("/social/library", boss, servedLibrary(libraryOf([])), servedProjects().handler, servedPictures(picturesOf([
            pictureOf(1, "Entrance"), pictureOf(2, "Lobby", { inLibrary: true }), pictureOf(3, "Plan", { previewUrl: null }),
        ], 4)));
        const { user, window: chooser } = await openWindow();
        const window = await choose(user, chooser, "Tower Hamra");

        const grid = await within(window).findByRole("list", { name: "Pictures of the project" });
        expect(within(grid).getAllByRole("listitem")[0].querySelector("img")).toHaveAttribute("src", "/api/content-store/previews/1");
        const inLibrary = within(grid).getByRole("checkbox", { name: "Lobby" });
        expect(inLibrary).toBeChecked();
        expect(inLibrary).toBeDisabled();
        expect(within(grid).getByText("In the library")).toBeInTheDocument();
        expect(within(grid).getByRole("checkbox", { name: "Entrance" })).toBeEnabled();
        expect(within(window).getByText(/4 other files in this project can't be brought in/)).toBeInTheDocument();
        expect(within(window).getByRole("button", { name: "Bring in 0 pictures" })).toBeDisabled();

        // back to the projects
        await user.click(within(window).getByRole("button", { name: "Choose another project" }));
        expect(await screen.findByRole("button", { name: "Choose Villa Rizk" })).toBeInTheDocument();
    });

    it("brings in the pictures ticked, says how many, and the library shows them with their mark", async () => {
        const live = liveLibrary(libraryOf([]));
        const sent: unknown[] = [];
        renderApp("/social/library", boss, live.handler, servedProjects().handler, servedPictures(picturesOf([pictureOf(1, "Entrance"), pictureOf(2, "Lobby")])),
            http.post(`${assetsPath}/project-pictures/import`, async ({ request }) => {
                sent.push(await request.json());
                const added = [assetOf(11, "Entrance", { source: "project" })];
                live.box.library = libraryOf(added);
                return HttpResponse.json(added, { status: 201 });
            }));
        const { user, window: chooser } = await openWindow();
        const window = await choose(user, chooser, "Tower Hamra");
        await user.click(await within(window).findByRole("checkbox", { name: "Entrance" }));
        await user.click(within(window).getByRole("button", { name: "Bring in 1 picture" }));

        expect(await screen.findByText("1 picture brought in")).toBeInTheDocument();
        expect(sent).toEqual([{ projectId: 40, itemIds: [1] }]);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        const tile = (await screen.findByRole("button", { name: "Open Entrance" })).closest("li") as HTMLElement;
        expect(within(tile).getByText("Project")).toBeInTheDocument();
    });

    it("stops at 30 pictures and says so", async () => {
        const many = Array.from({ length: 32 }, (_, i) => pictureOf(100 + i, `Picture ${i + 1}`));
        renderApp("/social/library", boss, servedLibrary(libraryOf([])), servedProjects().handler, servedPictures(picturesOf(many)));
        const { user, window: chooser } = await openWindow();
        const window = await choose(user, chooser, "Tower Hamra");
        const boxes = await within(window).findAllByRole("checkbox");
        for (const box of boxes.slice(0, PROJECT_IMPORT_LIMIT)) fireEvent.click(box);

        expect(within(window).getByRole("button", { name: "Bring in 30 pictures" })).toBeEnabled();
        expect(within(window).getByText("You can bring in at most 30 pictures at a time.")).toBeInTheDocument();
        expect(boxes[30]).toBeDisabled();
        fireEvent.click(boxes[0]);
        expect(boxes[30]).toBeEnabled();
    });

    it("says so when the project has no pictures", async () => {
        renderApp("/social/library", boss, servedLibrary(libraryOf([])), servedProjects().handler, servedPictures(picturesOf([], 2)));
        const { user, window: chooser } = await openWindow();
        const window = await choose(user, chooser, "Tower Hamra");
        expect(await within(window).findByText("No pictures to bring in")).toBeInTheDocument();
        expect(within(window).getByText(/2 other files/)).toBeInTheDocument();
    });

    it("shows the API's own message for a project whose files the person may not open", async () => {
        renderApp("/social/library", boss, servedLibrary(libraryOf([])), servedProjects().handler, servedPictures({ status: 403, message: "You may not open this project's files." }));
        const { user, window: chooser } = await openWindow();
        const window = await choose(user, chooser, "Tower Hamra");
        expect(await within(window).findByText("You may not open this project's files.")).toBeInTheDocument();
        // another project can still be chosen
        await user.click(within(window).getByRole("button", { name: "Choose another project" }));
        expect(await screen.findByRole("button", { name: "Choose Villa Rizk" })).toBeInTheDocument();
    });

    it("shows the API's message when the import itself is refused", async () => {
        renderApp("/social/library", boss, servedLibrary(libraryOf([])), servedProjects().handler, servedPictures(picturesOf([pictureOf(1, "Entrance")])),
            http.post(`${assetsPath}/project-pictures/import`, () => HttpResponse.json({ type: "not_found", code: "not_found", message: "That project isn't here." }, { status: 404 })));
        const { user, window: chooser } = await openWindow();
        const window = await choose(user, chooser, "Tower Hamra");
        await user.click(await within(window).findByRole("checkbox", { name: "Entrance" }));
        await user.click(within(window).getByRole("button", { name: "Bring in 1 picture" }));
        expect(await within(window).findByText("That project isn't here.")).toBeInTheDocument();
        expect(screen.getByRole("dialog", { name: "Tower Hamra" })).toBeInTheDocument();
    });
});
