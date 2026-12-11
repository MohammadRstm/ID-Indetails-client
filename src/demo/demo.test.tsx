import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { tokenStore } from "@/api/tokenStore";
import { SessionProvider } from "@/app/session/SessionProvider";
import { server } from "@/test/server";
import ProjectRegionsPanel from "@/domains/website/analytics/ProjectRegionsPanel";
import type { WebsiteAnalytics } from "@/domains/website/analytics/analyticsApi";
import Presentation from "./presentation/Presentation";
import { useDemo } from "./useDemo";

// The public demo server's parts of the client: off everywhere the API has no /api/demo (the test server's default).

function wrap(children: ReactNode) {
    return render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <MemoryRouter initialEntries={["/login"]}>
                <SessionProvider>{children}</SessionProvider>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

function Probe() {
    return <p>{useDemo() ? "on the demo" : "not the demo"}</p>;
}

const onTheDemo = () => server.use(http.get("/api/demo", () => HttpResponse.json({ enabled: true })));

describe("the demo server's parts", () => {
    beforeEach(() => {
        tokenStore.set(null);
        localStorage.clear();
        sessionStorage.clear();
        server.use(http.post("/api/auth/refresh", () =>
            HttpResponse.json({ type: "authentication", code: "refresh_token_invalid", message: "No session." }, { status: 401 })));
    });

    it("knows it is not the demo when the API has no demo address", async () => {
        wrap(<Probe />);
        expect(await screen.findByText("not the demo")).toBeInTheDocument();
    });

    it("knows it is the demo when the API says so", async () => {
        onTheDemo();
        wrap(<Probe />);
        expect(await screen.findByText("on the demo")).toBeInTheDocument();
    });

    it("plays the lead's own presentation on the demo", async () => {
        onTheDemo();
        server.use(http.get("/api/demo/presentation", () => HttpResponse.json({
            steps: [{ chapter: "Welcome", title: "One system for the whole practice", body: "Everyone signs in to the same system.",
                persona: { kind: "staff", id: 1 }, path: "/company", settle: 0 }],
        })));
        // already signed in as the step's person and paused, so the step only opens its page
        sessionStorage.setItem("demo-presentation", JSON.stringify({ index: 0, playing: false, persona: "staff:1" }));
        wrap(<Presentation />);

        expect(await screen.findByText("One system for the whole practice")).toBeInTheDocument();
        expect(screen.getByText("Welcome · 1 / 1")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
    });

    it("never asks for a presentation off the demo", async () => {
        // an unanswered /api/demo/presentation would fail the test
        sessionStorage.setItem("demo-presentation", JSON.stringify({ index: 0, playing: true, persona: null }));
        wrap(<><Presentation /><Probe /></>);
        expect(await screen.findByText("not the demo")).toBeInTheDocument();
        expect(screen.queryByText(/ · 1 \//)).not.toBeInTheDocument();
    });
});

describe("projects by region", () => {
    const report = (projectRegions?: unknown) => ({ projectRegions }) as unknown as WebsiteAnalytics;

    it("shows each region's favourite project and the views by region", () => {
        render(<ProjectRegionsPanel data={report({
            regions: ["Lebanon", "Gulf"],
            rows: [
                { title: "Villa Kadmous", path: "/projects/villa-kadmous", views: [120, 30], total: 150 },
                { title: "Sky Tower", path: "/projects/sky-tower", views: [40, 90], total: 130 },
            ],
        })} />);

        expect(screen.getByText("Projects by region")).toBeInTheDocument();
        expect(screen.getByRole("columnheader", { name: "Gulf" })).toBeInTheDocument();
        // Lebanon's favourite is Villa Kadmous, the Gulf's is Sky Tower: each once among the leaders, once in the table
        expect(screen.getAllByText("Villa Kadmous")).toHaveLength(2);
        expect(screen.getAllByText("Sky Tower")).toHaveLength(2);
        // each region's favourite takes 75% of its project views
        expect(screen.getAllByText("75.0%")).toHaveLength(2);
    });

    it("isn't shown when the report has no regions (Google's own answers)", () => {
        const { container } = render(<ProjectRegionsPanel data={report()} />);
        expect(container).toBeEmptyDOMElement();
    });
});
