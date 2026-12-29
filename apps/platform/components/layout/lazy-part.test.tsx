// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";

const { reportError, toastError } = vi.hoisted(() => ({ reportError: vi.fn(), toastError: vi.fn() }));
vi.mock("@/lib/report-error", () => ({ reportError }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: toastError } }));
vi.mock("@/components/providers/language-provider", () => ({ useLanguage: () => ({ t: (key: string) => key }) }));

import { LazyPart, warmPart } from "./lazy-part";

const Sheet = ({ open }: { open: boolean }) => <div data-testid="sheet">{open ? "open" : "closed"}</div>;
const Ready = () => <p>ready</p>;
const settle = () => act(async () => { await Promise.resolve(); });

describe("LazyPart", () => {
    beforeEach(() => vi.clearAllMocks());
    afterEach(cleanup);

    it("downloads nothing until it is needed, then stays mounted when closed", async () => {
        const load = vi.fn(async () => Sheet);
        const view = (open: boolean) => <LazyPart load={load} when={open} props={{ open }} />;
        const { rerender } = render(view(false));
        await settle();
        expect(load).not.toHaveBeenCalled();

        rerender(view(true));
        await settle();
        expect(screen.getByTestId("sheet").textContent).toBe("open");

        rerender(view(false));
        expect(screen.getByTestId("sheet").textContent).toBe("closed");
        expect(load).toHaveBeenCalledTimes(1);
    });

    it("shows the other part when it is asked for another one, whether the first had arrived or not", async () => {
        const loadSheet = vi.fn(async () => Sheet);
        const loadReady = vi.fn(async () => Ready);
        const view = (load: typeof loadSheet | typeof loadReady) => <LazyPart load={load} when props={{ open: true }} fallback={<p>waiting</p>} />;
        const { rerender } = render(view(loadSheet));
        await settle();
        expect(screen.getByTestId("sheet")).toBeTruthy();

        rerender(view(loadReady));
        expect(screen.queryByTestId("sheet")).toBeNull();
        await settle();
        expect(screen.getByText("ready")).toBeTruthy();

        rerender(view(loadSheet));
        expect(screen.getByTestId("sheet")).toBeTruthy();
    });

    it("says a failed download, puts the opener back, and the next tap tries again", async () => {
        const dropped = new Error("Failed to load chunk");
        const load = vi.fn(async () => Sheet).mockRejectedValueOnce(dropped);
        const onFail = vi.fn();
        const view = (open: boolean) => <LazyPart load={load} when={open} props={{ open }} onFail={onFail} />;
        const { rerender } = render(view(true));
        await settle();
        expect(reportError).toHaveBeenCalledWith(dropped);
        expect(toastError).toHaveBeenCalledTimes(1);
        expect(onFail).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId("sheet")).toBeNull();

        rerender(view(false));
        rerender(view(true));
        await settle();
        expect(screen.getByTestId("sheet")).toBeTruthy();
    });

    it("a part nobody can tap for tries again when the connection comes back", async () => {
        const load = vi.fn(async () => Sheet).mockRejectedValueOnce(new Error("offline"));
        render(<LazyPart load={load} when props={{ open: true }} fallback={<p>waiting</p>} />);
        expect(screen.getByText("waiting")).toBeTruthy();
        await settle();
        expect(screen.queryByTestId("sheet")).toBeNull();
        await act(async () => { window.dispatchEvent(new Event("online")); });
        await settle();
        expect(screen.getByTestId("sheet")).toBeTruthy();
        expect(screen.queryByText("waiting")).toBeNull();
    });

    it("a part that is here already shows at once, without its placeholder, when it is mounted again", async () => {
        const load = async () => Sheet;
        const part = <LazyPart load={load} when props={{ open: true }} fallback={<p>waiting</p>} />;
        warmPart(load);
        await settle();
        render(part);
        expect(screen.getByTestId("sheet")).toBeTruthy();
        cleanup();
        render(part);
        expect(screen.queryByText("waiting")).toBeNull();
        expect(screen.getByTestId("sheet")).toBeTruthy();
    });

    it("a part downloaded ahead shows the moment it is opened, and stays while it closes", async () => {
        const load = async () => Sheet;
        const view = (open: boolean) => <LazyPart load={load} when={open} props={{ open }} fallback={<p>waiting</p>} />;
        const seen: string[] = [];
        const { rerender, container } = render(view(false));
        warmPart(load);
        await settle();
        new MutationObserver(() => seen.push(container.textContent ?? "")).observe(container, { childList: true, subtree: true });
        rerender(view(true));
        await settle();
        expect(seen).toEqual(["open"]);
        rerender(view(false));
        expect(screen.getByTestId("sheet").textContent).toBe("closed");
    });

    it("a silent part only reports", async () => {
        const load = vi.fn(async () => Sheet).mockRejectedValue(new Error("offline"));
        render(<LazyPart load={load} when props={{ open: true }} silent />);
        await settle();
        expect(reportError).toHaveBeenCalledTimes(1);
        expect(toastError).not.toHaveBeenCalled();
    });
});
