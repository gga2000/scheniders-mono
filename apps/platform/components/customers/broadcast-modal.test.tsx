// @vitest-environment jsdom
// Blocked customers and numbers that cannot be a WhatsApp mobile are left out
// of the send queue and the recipient count says so.

import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

const ui = vi.hoisted(() => ({ language: "en" }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        language: ui.language,
        t: (key: string, arg?: string | { count?: number }) =>
            typeof arg === "object" ? `${key}:${arg.count}` : arg ?? key,
    }),
}));
const stops = vi.hoisted(() => ({ data: new Set<string>() as ReadonlySet<string> | undefined, isError: false, isFetching: false, refetch: vi.fn() }));
vi.mock("@/hooks/use-win-back", () => ({ useStoppedPhones: () => stops }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
vi.mock("framer-motion", () => ({
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
    motion: new Proxy({}, { get: () => ({ children, className }: { children?: React.ReactNode; className?: string }) => <div className={className}>{children}</div> }),
}));

import { BroadcastModal } from "./broadcast-modal";

afterEach(cleanup);

describe("BroadcastModal recipients", () => {
    it("counts only sendable customers and reports who was left out", () => {
        render(
            <BroadcastModal
                isOpen
                onClose={() => {}}
                canCopyNumbers={false}
                recipients={[
                    { phone: "7701234567", name: "A", is_blacklisted: false },
                    { phone: "7701234568", name: "B", is_blacklisted: true },
                    { phone: "12345", name: "C", is_blacklisted: false },
                ]}
            />,
        );
        const text = document.body.textContent ?? "";
        expect(text).toContain("customers.broadcast.recipients:1");
        expect(text).toContain("customers.broadcast.blockedSkipped:1");
        expect(text).toContain("customers.broadcast.invalidSkipped:1");
        expect(screen.queryByText(/customers.broadcast.recipients:3/)).toBeNull();
    });

    it("offers Cancel beside Next while composing, and Cancel closes the dialog", () => {
        const onClose = vi.fn();
        render(<BroadcastModal isOpen onClose={onClose} canCopyNumbers={false} recipients={[{ phone: "7701234567", name: "A", is_blacklisted: false }]} />);
        fireEvent.click(screen.getByRole("button", { name: "common.cancel" }));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});

describe("BroadcastModal greeting", () => {
    const chatText = (link: Element) => new URL(link.getAttribute("href") ?? "").searchParams.get("text");

    it("greets by the first name, and without a name for a customer saved without one", () => {
        render(
            <BroadcastModal
                isOpen
                onClose={() => {}}
                canCopyNumbers={false}
                recipients={[
                    { phone: "7701234567", name: "علي حسن", is_blacklisted: false },
                    { phone: "7701234568", name: "بدون اسم", is_blacklisted: false },
                ]}
            />,
        );
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "هلا {name}، وصلتنا بضاعة جديدة" } });
        fireEvent.click(screen.getByRole("button", { name: "customers.broadcast.next" }));

        const links = screen.getAllByRole("link");
        expect(links.map(chatText)).toEqual(["هلا علي، وصلتنا بضاعة جديدة", "هلا، وصلتنا بضاعة جديدة"]);
        // The stand-in is not shown as if it were a name: the number stands in its place.
        expect(document.body.textContent).toContain("علي حسن");
        expect(document.body.textContent).not.toContain("بدون اسم");
    });
});

describe("BroadcastModal and customers who asked for no more messages", () => {
    afterEach(() => { Object.assign(stops, { data: new Set(), isError: false }); });
    const two = [
        { phone: "7701234567", name: "علي", is_blacklisted: false },
        { phone: "7701234568", name: "نور", is_blacklisted: false },
    ];
    const next = () => screen.getByRole<HTMLButtonElement>("button", { name: "customers.broadcast.next" });
    const write = () => fireEvent.change(screen.getByRole("textbox"), { target: { value: "هلا {name}" } });

    it("leaves them out of the list and says so", () => {
        stops.data = new Set(["7701234568"]);
        render(<BroadcastModal isOpen onClose={() => {}} canCopyNumbers recipients={two} />);
        expect(document.body.textContent).toContain("customers.broadcast.recipients:1");
        expect(document.body.textContent).toContain("customers.broadcast.stoppedSkipped:1");
        write();
        fireEvent.click(next());
        expect(screen.getAllByRole("link").map((a) => a.getAttribute("href")?.split("?")[0])).toEqual(["https://wa.me/9647701234567"]);
    });

    it("does not go on, or give the numbers, before it knows who they are", () => {
        Object.assign(stops, { data: undefined, isError: true });
        render(<BroadcastModal isOpen onClose={() => {}} canCopyNumbers recipients={two} />);
        write();
        expect(next().disabled).toBe(true);
        expect(screen.getByRole<HTMLButtonElement>("button", { name: "customers.broadcast.copyNumbers" }).disabled).toBe(true);
        fireEvent.click(screen.getByRole("button", { name: "customers.broadcast.stopCheckRetry" }));
        expect(stops.refetch).toHaveBeenCalled();
    });
});

describe("BroadcastModal message field direction", () => {
    afterEach(() => { ui.language = "en"; });
    const one = [{ phone: "7701234567", name: "A", is_blacklisted: false }];

    it("lays the empty field's placeholder out in the UI language's direction, left-set", () => {
        ui.language = "ar";
        render(<BroadcastModal isOpen onClose={() => {}} canCopyNumbers={false} recipients={one} />);
        const box = screen.getByRole("textbox");
        expect(box.getAttribute("dir")).toBe("rtl");
        expect(box.className).toContain("text-left");
        expect(document.documentElement.getAttribute("dir")).toBeNull();
    });

    it("lets typed text set its own direction", () => {
        render(<BroadcastModal isOpen onClose={() => {}} canCopyNumbers={false} recipients={one} />);
        const box = screen.getByRole("textbox");
        expect(box.getAttribute("dir")).toBe("ltr");
        fireEvent.change(box, { target: { value: "هلا" } });
        // Queried again: the motion stub above remounts the dialog's subtree on each render.
        expect(screen.getByRole("textbox").getAttribute("dir")).toBe("auto");
    });
});
