// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast, useToast } from "./use-toast";

afterEach(() => act(() => toast.dismiss()));

describe("toast", () => {
    it("folds a repeated message into one and counts it", () => {
        const { result } = renderHook(() => useToast());
        act(() => { toast.success("Saved"); toast.success("Saved"); });
        expect(result.current.toasts).toHaveLength(1);
        expect(result.current.toasts[0]?.count).toBe(2);
    });

    it("keeps two messages apart when each has its own button", () => {
        const { result } = renderHook(() => useToast());
        const first = vi.fn();
        const second = vi.fn();
        act(() => {
            toast.success("Envoy is back in stock", { action: { label: "Undo", onClick: first } });
            toast.success("Envoy is back in stock", { action: { label: "Undo", onClick: second } });
        });
        expect(result.current.toasts).toHaveLength(2);
        result.current.toasts[0]?.action?.onClick();
        expect(second).toHaveBeenCalled();
        expect(first).not.toHaveBeenCalled();
    });
});
