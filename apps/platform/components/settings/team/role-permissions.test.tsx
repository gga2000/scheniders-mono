import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const select = vi.fn();
vi.mock("@/lib/supabase", () => ({ supabase: { from: () => ({ select }) } }));
vi.mock("@/app/actions/permissions", () => ({ toggleRolePermissionAction: vi.fn() }));

import { LanguageProvider } from "@/components/providers/language-provider";
import { RolePermissions } from "./role-permissions";

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("RolePermissions", () => {
    it("says so when the ticks cannot be read, and reads them again on a tap", async () => {
        localStorage.setItem("schneiders_language", "en");
        vi.spyOn(console, "error").mockImplementation(() => undefined);
        select.mockResolvedValueOnce({ data: null, error: { message: "offline" } });
        select.mockResolvedValueOnce({ data: [], error: null });
        render(<LanguageProvider><RolePermissions /></LanguageProvider>);

        expect(await screen.findByRole("alert")).toBeTruthy();
        expect(screen.queryByRole("table")).toBeNull();

        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(await screen.findByRole("table")).toBeTruthy();
        expect(screen.queryByRole("alert")).toBeNull();
    });
});
