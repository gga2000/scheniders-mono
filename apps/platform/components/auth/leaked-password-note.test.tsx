import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LeakedPasswordNote } from "./leaked-password-note";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (k: string, vars?: Record<string, string>) => (vars?.password ? `${k}:${vars.password}` : k) }),
    useTextDir: () => "ltr",
}));

describe("LeakedPasswordNote", () => {
    afterEach(cleanup);

    it("offers the shop's address on the end in one tap", () => {
        const onUseFix = vi.fn();
        render(<LeakedPasswordNote fix="ahmead11lmi" onUseFix={onUseFix} />);
        expect(screen.getByText("password.leaked.addShop")).toBeTruthy();
        fireEvent.click(screen.getByTestId("leaked-password-fix"));
        expect(onUseFix).toHaveBeenCalledWith("ahmead11lmi");
        expect(screen.getByText("password.leaked.use:ahmead11lmi")).toBeTruthy();
    });

    it("asks for a word of their own when there is no address to add", () => {
        render(<LeakedPasswordNote fix={null} />);
        expect(screen.getByText("password.leaked.addWord")).toBeTruthy();
        expect(screen.queryByTestId("leaked-password-fix")).toBeNull();
    });
});
