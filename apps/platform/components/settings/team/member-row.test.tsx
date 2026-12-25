import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LanguageProvider } from "@/components/providers/language-provider";
import { MemberRow } from "./member-row";
import type { UserProfile } from "./team-shared";

afterEach(cleanup);

const MEMBER: UserProfile = {
    id: "member-1",
    email: "sara@example.com",
    display_name: "Sara",
    role: "employee",
    avatar_url: null,
    is_active: true,
    last_login_at: null,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
};

describe("MemberRow", () => {
    it("keeps the pause switch on every screen: nothing else in the app pauses a member", () => {
        localStorage.setItem("schneiders_language", "en");
        const onToggle = vi.fn();
        render(<LanguageProvider><ul><MemberRow member={MEMBER} onToggle={onToggle} onManage={() => undefined} /></ul></LanguageProvider>);
        const pause = screen.getByRole("switch", { name: "Sara can sign in" });
        for (let el: HTMLElement | null = pause; el; el = el.parentElement) {
            expect(el.className).not.toMatch(/(^|[\s:])hidden(\s|$)/);
        }
        fireEvent.click(pause);
        expect(onToggle).toHaveBeenCalledTimes(1);
    });
});
