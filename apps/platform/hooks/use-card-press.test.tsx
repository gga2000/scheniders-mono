/// <reference types="vitest/globals" />
// @vitest-environment jsdom

import { createPortal } from "react-dom";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useOrderStore } from "@/store/use-order-store";
import { useCardPress } from "./use-card-press";

const open = vi.fn();

function Card() {
    const press = useCardPress(open);
    return (
        <div {...press}>
            <div data-testid="empty"><span>Zainab</span></div>
            <button type="button"><svg data-testid="picture" /></button>
            <div data-own-press=""><i data-testid="gap" /></div>
            {createPortal(<p>A window opened from the card</p>, document.body)}
        </div>
    );
}

const press = (element: Element, detail = 1) => {
    fireEvent.pointerDown(element);
    fireEvent.click(element, { detail });
};
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
    vi.useFakeTimers();
    render(<Card />);
});
afterEach(() => {
    vi.useRealTimers();
    window.getSelection()?.removeAllRanges();
    useOrderStore.getState().setEditingCell(null);
    open.mockReset();
    cleanup();
});

describe("useCardPress", () => {
    it("opens at once from an empty part of the card", () => {
        press(screen.getByTestId("empty"));
        expect(open).toHaveBeenCalledTimes(1);
    });

    it("opens from a text once no second press followed", () => {
        press(screen.getByText("Zainab"));
        expect(open).not.toHaveBeenCalled();
        wait(250);
        expect(open).toHaveBeenCalledTimes(1);
    });

    it("leaves a text to the double press that selects a word", () => {
        press(screen.getByText("Zainab"));
        wait(120);
        press(screen.getByText("Zainab"), 2);
        wait(1000);
        expect(open).not.toHaveBeenCalled();
    });

    it("opens nothing when the press ends a selection", () => {
        window.getSelection()?.selectAllChildren(screen.getByText("Zainab"));
        press(screen.getByTestId("empty"));
        wait(1000);
        expect(open).not.toHaveBeenCalled();
    });

    it("leaves alone what has a press of its own, and the gaps between buttons", () => {
        press(screen.getByTestId("picture"));
        press(screen.getByTestId("gap"));
        wait(1000);
        expect(open).not.toHaveBeenCalled();
    });

    it("only closes a menu that hangs open, and opens on the next press", () => {
        const menu = document.body.appendChild(document.createElement("div"));
        menu.setAttribute("data-radix-popper-content-wrapper", "");
        menu.innerHTML = '<div role="menu"></div>';
        const card = screen.getByTestId("empty");
        fireEvent.pointerDown(card);
        menu.remove(); // the menu closes on the way down
        fireEvent.click(card, { detail: 1 });
        expect(open).not.toHaveBeenCalled();
        press(card);
        expect(open).toHaveBeenCalledTimes(1);
    });

    it("only ends an edit that is open on a card", () => {
        useOrderStore.getState().setEditingCell({ orderId: "o1", field: "phone" });
        press(screen.getByTestId("empty"));
        wait(1000);
        expect(open).not.toHaveBeenCalled();
    });

    it("does not hear a window that was opened from the card", () => {
        press(screen.getByText("A window opened from the card"));
        wait(1000);
        expect(open).not.toHaveBeenCalled();
    });
});
