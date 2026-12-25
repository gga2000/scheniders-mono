import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { toast, useToast } from "./use-toast";

describe("two of the same message at once", () => {
    const { result } = renderHook(() => useToast());
    afterEach(() => act(() => { result.current.toasts.forEach(({ id }) => result.current.dismiss(id)); }));

    it("become one, whose Undo takes back the change made last", () => {
        const first = vi.fn();
        const second = vi.fn();
        act(() => {
            toast.success("الحالة تحدّثت", { description: "الطلب صار مؤكد", action: { label: "تراجع", onClick: first } });
            toast.success("الحالة تحدّثت", { description: "الطلب صار مؤكد", action: { label: "تراجع", onClick: second } });
        });
        expect(result.current.toasts).toHaveLength(1);
        expect(result.current.toasts[0].count).toBe(2);
        result.current.toasts[0].action?.onClick();
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });
});
