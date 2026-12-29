// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BottomSheetContent, Dialog, DialogTitle } from "@scheniders/ui/dialog";

/** The browser's stack of windows that wait for Back: only the newest one hears it, once. */
let waiting: FakeCloseWatcher[] = [];
class FakeCloseWatcher extends EventTarget {
    constructor() {
        super();
        waiting.push(this);
    }
    destroy() {
        waiting = waiting.filter((watcher) => watcher !== this);
    }
}
const back = () => act(() => {
    const newest = waiting.at(-1);
    newest?.destroy();
    newest?.dispatchEvent(new Event("close"));
});

function Sheet({ name, stays = false, onClosed }: { name: string; stays?: boolean; onClosed?: () => void }) {
    const [open, setOpen] = useState(true);
    const close = () => {
        onClosed?.();
        if (!stays) setOpen(false);
    };
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            {open && <BottomSheetContent onClose={close} aria-describedby={undefined}><DialogTitle>{name}</DialogTitle></BottomSheetContent>}
        </Dialog>
    );
}

beforeEach(() => {
    waiting = [];
    vi.stubGlobal("CloseWatcher", FakeCloseWatcher);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it("Back closes the newest sheet, then the one under it, then belongs to the page", () => {
    render(<><Sheet name="order" /><Sheet name="status" /></>);
    back();
    expect(screen.queryByText("status")).toBeNull();
    expect(screen.queryByText("order")).not.toBeNull();
    back();
    expect(screen.queryByText("order")).toBeNull();
    expect(waiting).toHaveLength(0);
});

it("a sheet that stays open hears the next Back too", () => {
    const onClosed = vi.fn();
    render(<Sheet name="new order" stays onClosed={onClosed} />);
    back();
    back();
    expect(onClosed).toHaveBeenCalledTimes(2);
    expect(waiting).toHaveLength(1);
});

it("a sheet opens where the browser has no CloseWatcher", () => {
    vi.unstubAllGlobals();
    render(<Sheet name="order" />);
    expect(screen.queryByText("order")).not.toBeNull();
});
