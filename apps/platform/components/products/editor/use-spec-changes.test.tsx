import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const saved = [{ attribute_def_id: "season", value: "winter" }, { attribute_def_id: "family", value: "oriental" }];
const save = vi.fn();
const toastError = vi.fn();
const invalidateQueries = vi.fn();
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries }) }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ tenantId: "t1" }) }));
vi.mock("@/hooks/use-toast", () => ({ toast: { error: (m: string) => toastError(m) } }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("@/hooks/use-product-attributes-query", () => ({ attributeKeys: { usage: () => ["attrs", "usage"] } }));
vi.mock("@/hooks/use-product-attribute-values", () => ({
    attributeValueKeys: { forProduct: (id: string) => ["values", id] },
    saveProductAttributeValues: (...args: unknown[]) => save(...args),
    useProductAttributeValuesQuery: (id?: string) => ({ data: id ? saved : undefined }),
}));

import { useSpecChanges } from "./use-spec-changes";

describe("useSpecChanges", () => {
    beforeEach(() => {
        for (const m of [save, toastError, invalidateQueries]) m.mockReset().mockResolvedValue(undefined);
    });

    it("shows held changes over the saved specs, and a value set back is no change", () => {
        const { result } = renderHook(() => useSpecChanges("p1"));
        act(() => {
            result.current.changes.set("season", "summer");
            result.current.changes.unset("family");
            result.current.changes.set("meters", 8);
        });
        expect(result.current.changes.values).toEqual({ season: "summer", meters: 8 });
        expect(result.current.count).toBe(3);
        act(() => {
            result.current.changes.set("season", "winter");
            result.current.changes.unset("meters");
        });
        expect(result.current.count).toBe(1);
        expect(save).not.toHaveBeenCalled();
    });

    it("writes a new product's specs under the id «احفظ» just made, then lets them go", async () => {
        const { result } = renderHook(() => useSpecChanges(undefined));
        act(() => result.current.changes.set("season", "summer"));
        expect(result.current.changes.values).toEqual({ season: "summer" });
        let ok = false;
        await act(async () => {
            ok = await result.current.apply("new-1");
        });
        expect(ok).toBe(true);
        expect(save).toHaveBeenCalledWith("new-1", "t1", { season: "summer" });
        expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ["values", "new-1"] });
        expect(result.current.count).toBe(0);
    });

    it("keeps what failed for the next save, and says so", async () => {
        vi.spyOn(console, "error").mockImplementation(() => {});
        save.mockRejectedValueOnce(new Error("down"));
        const { result } = renderHook(() => useSpecChanges("p1"));
        act(() => result.current.changes.unset("family"));
        let ok = true;
        await act(async () => {
            ok = await result.current.apply();
        });
        expect(ok).toBe(false);
        expect(toastError).toHaveBeenCalledWith("productEditor.specs.notSaved");
        expect(result.current.count).toBe(1);
    });
});
