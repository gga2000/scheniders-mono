/// <reference types="vitest/globals" />
// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { PageSettings } from "./pages-settings";

const sells = vi.hoisted(() => ({ wholesale: false }));
vi.mock("@/hooks/use-tenant", () => ({ useSellsWholesale: () => sells.wholesale }));

afterEach(cleanup);

function cells(route: string) {
    const row = screen.getByTestId(`page-row-${route}`);
    return within(row).getAllByRole("cell").slice(1).map((c) => c.textContent);
}

describe("PageSettings", () => {
    it("shows the real rule: orders open to every role", () => {
        render(<LanguageProvider><PageSettings /></LanguageProvider>);
        expect(cells("/orders")).toEqual(["يفتحها", "يفتحها", "يفتحها"]);
    });

    it("finances: admin only, plus anyone given the financial permission", () => {
        render(<LanguageProvider><PageSettings /></LanguageProvider>);
        expect(cells("/finances")).toEqual(["يفتحها", "ما يفتحها", "ما يفتحها"]);
        expect(screen.getByTestId("page-row-/finances").textContent).toContain("عرض البيانات المالية");
    });

    it("printing: staff yes, viewer no", () => {
        render(<LanguageProvider><PageSettings /></LanguageProvider>);
        expect(cells("/printing")).toEqual(["يفتحها", "يفتحها", "ما يفتحها"]);
    });

    it("wholesale: named only for a store that sells to shops", () => {
        render(<LanguageProvider><PageSettings /></LanguageProvider>);
        expect(screen.queryByTestId("page-row-/wholesale")).toBeNull();
        cleanup();
        sells.wholesale = true;
        render(<LanguageProvider><PageSettings /></LanguageProvider>);
        expect(cells("/wholesale")).toEqual(["يفتحها", "ما يفتحها", "ما يفتحها"]);
    });
});
