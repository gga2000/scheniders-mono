/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PhonePageGate } from "./phone-page-gate";

vi.mock("./computer-only-screen", () => ({
    ComputerOnlyScreen: ({ nameKey, onOpenAnyway }: { nameKey: string; onOpenAnyway: () => void }) => (
        <button type="button" data-testid="computer-only" onClick={onOpenAnyway}>{nameKey}</button>
    ),
}));

afterEach(cleanup);

const page = <div data-testid="the-page" />;

describe("PhonePageGate", () => {
    it("never stands in front of a page on a computer", () => {
        render(<PhonePageGate pathname="/printing" isPhone={false}>{page}</PhonePageGate>);
        expect(screen.getByTestId("the-page")).toBeTruthy();
        expect(screen.queryByTestId("computer-only")).toBeNull();
    });

    it("lets the daily pages through on a phone", () => {
        render(<PhonePageGate pathname="/orders" isPhone>{page}</PhonePageGate>);
        expect(screen.getByTestId("the-page")).toBeTruthy();
    });

    it("shows a computer tool as the computer screen on a phone, until asked for here", () => {
        render(<PhonePageGate pathname="/printing" isPhone>{page}</PhonePageGate>);
        expect(screen.queryByTestId("the-page")).toBeNull();
        expect(screen.getByTestId("computer-only").textContent).toBe("nav.printing");
        fireEvent.click(screen.getByTestId("computer-only"));
        expect(screen.getByTestId("the-page")).toBeTruthy();
    });
});
