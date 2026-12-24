import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Dialog, DialogContent, DialogTitle } from "@scheniders/ui/dialog";
import { useModalFocus } from "@scheniders/ui/focus-return";

// Where the keyboard goes when a window opens and closes. Our windows are
// opened with `open={...}`, not with Radix's own trigger, so nothing did this
// for them: focus fell to the top of the page.

afterEach(cleanup);

/** Presses a button the way a keyboard or a mouse does: it has the focus first. */
function press(name: string) {
    const button = screen.getByRole("button", { name });
    button.focus();
    fireEvent.click(button);
    return button;
}

describe("a shared window", () => {
    function Screen({ field }: { field: boolean }) {
        const [open, setOpen] = useState(false);
        return (
            <>
                <button type="button" onClick={() => setOpen(true)}>edit</button>
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogContent aria-describedby={undefined}>
                        <DialogTitle>window</DialogTitle>
                        {field && <input aria-label="name" autoFocus />}
                    </DialogContent>
                </Dialog>
            </>
        );
    }

    it.each([
        ["with nothing focused inside", false],
        ["with a field that takes the focus as it opens", true],
    ])("%s, gives focus back to the button that opened it", async (_name, field) => {
        render(<Screen field={field} />);
        const opener = press("edit");
        const dialog = await screen.findByRole("dialog");
        await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
        fireEvent.keyDown(document.activeElement ?? dialog, { key: "Escape" });
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        await waitFor(() => expect(document.activeElement).toBe(opener));
    });
});

describe("a hand-made window", () => {
    function Sheet({ onClose }: { onClose: () => void }) {
        const ref = useModalFocus<HTMLDivElement>(true, onClose);
        return (
            <div ref={ref} role="dialog" aria-modal="true" aria-label="sheet">
                <button type="button">first</button>
                <button type="button">last</button>
            </div>
        );
    }
    function Screen() {
        const [open, setOpen] = useState(false);
        return (
            <>
                <button type="button" onClick={() => setOpen(true)}>open</button>
                {open && <Sheet onClose={() => setOpen(false)} />}
            </>
        );
    }

    it("takes the focus, keeps Tab inside and closes on Escape back to its opener", async () => {
        render(<Screen />);
        const opener = press("open");
        const sheet = await screen.findByRole("dialog");
        expect(document.activeElement).toBe(sheet);

        fireEvent.keyDown(sheet, { key: "Tab", shiftKey: true });
        expect(document.activeElement?.textContent).toBe("last");
        fireEvent.keyDown(document.activeElement ?? sheet, { key: "Tab" });
        expect(document.activeElement?.textContent).toBe("first");

        fireEvent.keyDown(document.activeElement ?? sheet, { key: "Escape" });
        expect(screen.queryByRole("dialog")).toBeNull();
        expect(document.activeElement).toBe(opener);
    });
});
