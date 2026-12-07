import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PlatformChips from "./PlatformChips";
import { PlatformLogo, PlatformName, Where } from "./PlatformLogo";

describe("the platform logos", () => {
    it("draws each brand's mark as a decorative picture of the size asked for, 16 pixels by default", () => {
        const { container } = render(<><PlatformLogo platform="facebook" /><PlatformLogo platform="instagram" size={24} /></>);
        const [facebook, instagram] = Array.from(container.querySelectorAll("svg"));
        expect(facebook).toHaveAttribute("aria-hidden", "true");
        expect(facebook).toHaveAttribute("data-platform", "facebook");
        expect(facebook).toHaveAttribute("width", "16");
        expect(facebook.querySelector("circle")).toHaveAttribute("fill", "#1877F2");
        expect(instagram).toHaveAttribute("aria-hidden", "true");
        expect(instagram).toHaveAttribute("data-platform", "instagram");
        expect(instagram).toHaveAttribute("width", "24");
        expect(instagram.querySelector("linearGradient")).not.toBeNull();
        expect(screen.queryByRole("img")).toBeNull();
    });

    it("keeps the platform's name as text beside its logo, and a place's words with it", () => {
        render(<><PlatformName platform="instagram" /><Where platform="facebook" placement="story">{" · waiting"}</Where></>);
        expect(screen.getByText("Instagram")).toBeInTheDocument();
        expect(screen.getByText("Facebook story · waiting")).toBeInTheDocument();
    });

    it("gives two Instagram logos on one page each their own gradient", () => {
        const { container } = render(<><PlatformLogo platform="instagram" /><PlatformLogo platform="instagram" /></>);
        const ids = Array.from(container.querySelectorAll("linearGradient")).map((g) => g.id);
        expect(new Set(ids).size).toBe(2);
    });

    it("offers All, Facebook and Instagram chips that say which is on", () => {
        render(<PlatformChips value="facebook" onChange={() => undefined} />);
        expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
        expect(screen.getByRole("button", { name: "Facebook" })).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByRole("button", { name: "Instagram" })).toBeInTheDocument();
    });
});
