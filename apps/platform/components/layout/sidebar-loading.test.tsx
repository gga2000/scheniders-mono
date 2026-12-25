// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MENU_OPEN_ATTRIBUTE, SIDEBAR_SCRIPT, SIDEBAR_STORAGE_KEY } from "@/lib/sidebar-state";
import { SidebarLoading } from "./sidebar-loading";

const run = () => new Function(SIDEBAR_SCRIPT)();
const marked = () => document.documentElement.hasAttribute(MENU_OPEN_ATTRIBUTE);

afterEach(() => {
    cleanup();
    localStorage.clear();
    document.documentElement.removeAttribute(MENU_OPEN_ATTRIBUTE);
});

describe("the sidebar's outline", () => {
    it("is told it is open only when this device keeps it open", () => {
        run();
        expect(marked()).toBe(false);
        localStorage.setItem(SIDEBAR_STORAGE_KEY, "true");
        run();
        expect(marked()).toBe(false);
        localStorage.setItem(SIDEBAR_STORAGE_KEY, "false");
        run();
        expect(marked()).toBe(true);
    });

    it("holds no links: the member's role is not known yet", () => {
        render(<SidebarLoading />);
        expect(screen.getByTestId("sidebar-loading").querySelectorAll("a, button")).toHaveLength(0);
    });
});
