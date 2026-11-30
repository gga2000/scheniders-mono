import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LeakedPasswordNote } from "./leaked-password-note";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, vars?: Record<string, string>) => (vars?.password ? `${k}:${vars.password}` : k) }),
    useTextDir: () => "ltr",
}));

describe("LeakedPasswordNote", () => {
    afterEach(cleanup);

    it("offers the strong password it is given in one tap", () => {
        const onUseFix = vi.fn();
        render(<LeakedPasswordNote fix="Kp7q-2mZx-9rTa-B4wn" onUseFix={onUseFix} />);
        expect(screen.getByText("password.leaked.useStrong")).toBeTruthy();
        fireEvent.click(screen.getByTestId("leaked-password-fix"));
        expect(onUseFix).toHaveBeenCalledWith("Kp7q-2mZx-9rTa-B4wn");
        expect(screen.getByText("password.leaked.use:Kp7q-2mZx-9rTa-B4wn")).toBeTruthy();
    });

    it("asks for a word of their own when there is no address to add", () => {
        render(<LeakedPasswordNote fix={null} />);
        expect(screen.getByText("password.leaked.addWord")).toBeTruthy();
        expect(screen.queryByTestId("leaked-password-fix")).toBeNull();
    });
});
