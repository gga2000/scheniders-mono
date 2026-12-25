import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { signupShopLooks } from "@/lib/signup-shop-looks";
import { SignupStage } from "@/app/(auth)/signup/signup-stage";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${Object.values(vars).join(" ")}` : key),
        language: "ar",
    }),
    useTextDir: () => "rtl",
}));
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut: vi.fn().mockResolvedValue({ error: null }) } } }));
vi.mock("@/lib/signup-confirm-mail", () => ({ FIRST_PAGE: "/", sendSignupConfirmMail: vi.fn().mockResolvedValue(null) }));
vi.mock("@/lib/fermi-pixel", () => ({ trackSignupComplete: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/hooks/use-leaked-password", () => ({ useLeakedPassword: () => false }));
vi.mock("@/components/auth/auth-hero", () => ({ AuthHero: () => <div data-testid="promise" /> }));

const LOOKS = signupShopLooks("usefermi.com");
const EMPTY = { name: "", phone: "", slug: null, sells: [] };
const fetchMock = vi.fn();
const taken = new Set<string>();

const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const step = () => screen.getByTestId("signup-steps").dataset.step;
const next = () => fireEvent.submit(document.querySelector("form") as HTMLFormElement);
const type = (id: string, value: string) => fireEvent.change(document.getElementById(id) as HTMLElement, { target: { value } });
const signupCalls = () => fetchMock.mock.calls.filter(([url]) => url === "/api/auth/signup");

beforeEach(() => {
    taken.clear();
    fetchMock.mockReset();
    fetchMock.mockImplementation((url: string) => {
        if (url.startsWith("/api/auth/slug-available")) {
            const slug = new URL(url, "https://x.test").searchParams.get("slug") ?? "";
            return json(200, taken.has(slug) ? { available: false, reason: "taken", suggestion: `${slug}-2` } : { available: true });
        }
        if (url === "/api/auth/signup") return json(409, { code: "slug_taken", suggestion: "noon-2" });
        return json(200, {});
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
    window.innerWidth = 1440;
    Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("SignupStage", () => {
    it("asks one question at a time and does not move on without its answer", async () => {
        render(<SignupStage handover={EMPTY} looks={LOOKS} />);
        expect(step()).toBe("sells");
        expect(screen.getByTestId("promise")).toBeTruthy();
        next();
        expect(step()).toBe("sells");
        expect(screen.getByTestId("signup-sells-error").textContent).toContain("signup.err.sells");

        fireEvent.click(screen.getByTestId("signup-sells-clothing"));
        next();
        expect(step()).toBe("shop");
        expect(document.activeElement?.id).toBe("signup-business-name");
        next();
        expect(step()).toBe("shop");
        expect(screen.getByTestId("signup-business-name-error")).toBeTruthy();

        type("signup-business-name", "Noon");
        next();
        expect(step()).toBe("account");
        expect(signupCalls()).toHaveLength(0);
    });

    it("draws the shop beside the form: the trade's photo, then the name and the address", async () => {
        render(<SignupStage handover={EMPTY} looks={LOOKS} />);
        fireEvent.click(screen.getByTestId("signup-sells-clothing"));
        const phone = await screen.findByTestId("new-shop-phone");
        expect(phone.querySelector("img")?.getAttribute("src")).toBe(LOOKS.fashion?.photo);
        next();
        type("signup-business-name", "Noon");
        expect(phone.textContent).toContain("Noon");
        expect(screen.getByTestId("signup-shop-in-the-making").textContent).toContain("noon.");
        // The first kind ticked decides the look, as it does for the shop itself.
        fireEvent.click(screen.getByTestId("signup-step-back"));
        fireEvent.click(screen.getByTestId("signup-sells-perfume"));
        expect(screen.getByTestId("new-shop-phone").querySelector("img")?.getAttribute("src")).toBe(LOOKS.fashion?.photo);
    });

    it("keeps every answer on the way back", () => {
        render(<SignupStage handover={EMPTY} looks={LOOKS} />);
        fireEvent.click(screen.getByTestId("signup-sells-clothing"));
        next();
        type("signup-business-name", "Noon");
        next();
        type("signup-email", "a@b.co");
        fireEvent.click(screen.getByTestId("signup-step-back"));
        expect(step()).toBe("shop");
        next();
        expect((document.getElementById("signup-email") as HTMLInputElement).value).toBe("a@b.co");
    });

    it("opens on the one question usefermi.com has not asked", () => {
        render(<SignupStage handover={{ name: "Noon", phone: "07701234567", slug: "noon", sells: ["clothing"] }} looks={LOOKS} />);
        expect(step()).toBe("account");
        expect((document.getElementById("signup-phone") as HTMLInputElement).value).toBe("07701234567");
    });

    it("a mistake in an earlier answer opens its question again", async () => {
        render(<SignupStage handover={{ name: "Noon", phone: "", slug: "noon", sells: ["clothing"] }} looks={LOOKS} />);
        await waitFor(() => expect(screen.getByTestId("signup-store-address-line").dataset.state).toBe("available"));
        type("signup-email", "a@b.co");
        type("signup-password", "a-long-password-9");
        next();
        await waitFor(() => expect(signupCalls()).toHaveLength(1));
        // Someone took the address a moment earlier: back to it, with a free one to take.
        await waitFor(() => expect(step()).toBe("shop"));
        expect((screen.getByTestId("signup-store-address") as HTMLInputElement).value).toBe("noon");
        fireEvent.click(await screen.findByTestId("signup-store-address-suggestion"));
        expect((screen.getByTestId("signup-store-address") as HTMLInputElement).value).toBe("noon-2");
    });

    it("an address that cannot be used stops the second question and opens its field", async () => {
        taken.add("noon");
        render(<SignupStage handover={{ name: "", phone: "", slug: "noon", sells: ["clothing"] }} looks={LOOKS} />);
        type("signup-business-name", "Noon");
        await waitFor(() => expect(screen.getByTestId("signup-store-address-line").dataset.state).toBe("taken"));
        next();
        expect(step()).toBe("shop");
        expect(screen.getByTestId("signup-store-address")).toBeTruthy();
    });
});
