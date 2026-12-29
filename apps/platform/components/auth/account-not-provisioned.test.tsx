import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AccountNotProvisioned } from "./account-not-provisioned";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "ar" }), useTextDir: () => "rtl" }));

afterEach(cleanup);

describe("AccountNotProvisioned", () => {
    it("lets somebody who came in with Google open a shop of their own", () => {
        render(<AccountNotProvisioned email="owner@gmail.com" withGoogle onSignOut={vi.fn()} />);
        expect(screen.getByTestId("open-shop-with-google").getAttribute("href")).toBe("/signup?google=account");
    });

    it("offers it to no other account, which signs up with an email", () => {
        const onSignOut = vi.fn();
        render(<AccountNotProvisioned email="owner@shop.iq" withGoogle={false} onSignOut={onSignOut} />);
        expect(screen.queryByTestId("open-shop-with-google")).toBeNull();
        fireEvent.click(screen.getByText("auth.missing.signOut"));
        expect(onSignOut).toHaveBeenCalledTimes(1);
    });
});
