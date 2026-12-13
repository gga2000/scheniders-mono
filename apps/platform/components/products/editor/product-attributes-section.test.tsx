// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ProductAttributesSection } from "./product-attributes-section";
import type { SpecChanges } from "./use-spec-changes";

vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (k: string) => k, language: "en" }), useTextDir: () => "ltr" }));
const notes = {
    id: "def-notes",
    key: "notes",
    kind: "group_list",
    name_i18n: { en: "Notes" },
    group_keys: [{ key: "top", label_i18n: { en: "Top" } }],
    options: [],
};
vi.mock("@/hooks/use-product-attributes-query", () => ({ useAttributeDefsQuery: () => ({ data: [notes], refetch: vi.fn() }) }));

afterEach(cleanup);

/** The page's held specs, reduced to a state; `reset` stands in for «رجّع الكل». */
function Harness({ seen }: { seen: (values: Record<string, unknown>) => void }) {
    const [values, setValues] = useState<Record<string, unknown>>({});
    seen(values);
    const changes: SpecChanges = {
        values,
        set: (defId, value) => setValues((prev) => ({ ...prev, [defId]: value })),
        unset: (defId) =>
            setValues((prev) => {
                const rest = { ...prev };
                delete rest[defId];
                return rest;
            }),
    };
    return (
        <>
            <ProductAttributesSection changes={changes} />
            <button type="button" onClick={() => setValues({})}>
                reset
            </button>
        </>
    );
}

describe("ProductAttributesSection: a list of words", () => {
    it("holds the words as they are typed, keeps a trailing comma in the box, and empties on a reset", () => {
        let last: Record<string, unknown> = {};
        render(<Harness seen={(v) => (last = v)} />);
        const box = screen.getByLabelText("Notes — Top") as HTMLInputElement;

        fireEvent.change(box, { target: { value: "jasmine، " } });
        expect(last).toEqual({ "def-notes": { top: ["jasmine"] } });
        expect(box.value).toBe("jasmine، ");

        fireEvent.change(box, { target: { value: "jasmine، amber" } });
        expect(last).toEqual({ "def-notes": { top: ["jasmine", "amber"] } });

        fireEvent.click(screen.getByText("reset"));
        expect(box.value).toBe("");
    });
});
