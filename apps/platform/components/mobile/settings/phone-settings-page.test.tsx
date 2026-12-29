import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

/** Settings on a phone: every section is one row away, what needs the shop stands first, and a section opens alone. */

const H = vi.hoisted(() => ({ query: "", attention: [] as { kind: string }[] }));

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(H.query) }));
vi.mock("next/dynamic", () => ({ default: () => ({ section }: { section: string }) => <p>screen {section}</p> }));
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: ({ children, ...props }: React.ComponentProps<"a">) => <a {...props}>{children}</a> }));
vi.mock("@/hooks/use-language", () => ({ useLanguage: () => ({ t: (key: string) => key, language: "en" }), useTextDir: () => "ltr" }));
vi.mock("@/app/fonts/baloo", () => ({ balooArabic: { variable: "" } }));
vi.mock("@/components/plans/plan-gate", () => ({ PlanTabLock: () => null }));
vi.mock("@/hooks/use-settings-attention", () => ({ useSettingsAttention: () => H.attention }));
vi.mock("@/hooks/use-settings-status", () => ({
    useSettingsStatus: () => ({ billing: { value: "Team plan" }, team: { value: null }, messages: { value: "off" } }),
    useAttentionWords: () => (item: { kind: string }) => ({ title: `needs ${item.kind}`, detail: "", action: "fix", href: "/fix" }),
}));

import { SETTINGS_SECTIONS, settingsHref } from "@/lib/settings-sections";
import { PhoneSettingsPage } from "./phone-settings-page";

beforeEach(() => Object.assign(H, { query: "", attention: [] }));
afterEach(cleanup);

const hrefs = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));

describe("the list", () => {
    it("holds every section, with what it holds today", () => {
        render(<PhoneSettingsPage />);
        expect(hrefs().sort()).toEqual(SETTINGS_SECTIONS.filter((section) => section.group).map((section) => settingsHref(section.id)).sort());
        expect(screen.getByText("Team plan")).toBeTruthy();
        expect(screen.getByText("settings.orders.reminder: off")).toBeTruthy();
    });

    it("puts what needs the shop first", () => {
        H.attention = [{ kind: "wallet" }];
        render(<PhoneSettingsPage />);
        expect(hrefs()[0]).toBe("/fix");
        expect(screen.getByText("needs wallet")).toBeTruthy();
    });

    it("finds one setting by another word for it", () => {
        render(<PhoneSettingsPage />);
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "شعار" } });
        expect(hrefs()).toContain(settingsHref("business", "store-logo"));
    });
});

it("opens a section alone, an old address included", () => {
    H.query = "section=printing";
    render(<PhoneSettingsPage />);
    expect(screen.getByText("screen label")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
});
