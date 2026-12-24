import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noteServerAnswered, noteServerUnreachable } from "@/lib/connection";
import { ConnectionStatus } from "./connection-status";

vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string, vars?: { count?: number }) => (vars?.count === undefined ? key : `${key}:${vars.count}`) }),
    useTextDir: () => "ltr",
}));

let finish: () => void = () => {};
function Save() {
    const { mutate } = useMutation({ mutationFn: () => new Promise<void>((resolve) => { finish = resolve; }) });
    return <button onClick={() => mutate()}>save</button>;
}
const show = () => render(<QueryClientProvider client={new QueryClient()}><Save /><ConnectionStatus /></QueryClientProvider>);
const note = () => screen.queryByRole("status")?.textContent ?? null;
const drop = () => act(() => { noteServerUnreachable(); noteServerUnreachable(); });
const leaving = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
};

beforeEach(() => {
    vi.useFakeTimers();
    noteServerAnswered();
});
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});

describe("ConnectionStatus", () => {
    it("shows nothing while all is well, and names a weak line and its return", async () => {
        show();
        expect(note()).toBeNull();
        drop();
        expect(note()).toBe("connection.unreachable");
        expect(leaving()).toBe(false);
        act(() => noteServerAnswered());
        expect(note()).toBe("connection.back");
        await act(() => vi.advanceTimersByTimeAsync(4_000));
        expect(note()).toBeNull();
    });

    it("counts the changes that wait, asks before leaving, and says when they are saved", async () => {
        show();
        drop();
        fireEvent.click(screen.getByText("save"));
        await act(() => vi.advanceTimersByTimeAsync(10));
        expect(note()).toBe("connection.waiting:1");
        expect(leaving()).toBe(true);
        act(() => noteServerAnswered());
        await act(async () => { finish(); await vi.advanceTimersByTimeAsync(10); });
        expect(note()).toBe("connection.backSaved");
        expect(leaving()).toBe(false);
    });

    it("says a save is slow after six seconds", async () => {
        show();
        fireEvent.click(screen.getByText("save"));
        await act(() => vi.advanceTimersByTimeAsync(5_000));
        expect(note()).toBeNull();
        await act(() => vi.advanceTimersByTimeAsync(1_500));
        expect(note()).toBe("connection.slow");
    });
});
