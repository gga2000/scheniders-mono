import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { GoogleAtSignup } from "@/hooks/use-signup-google";
import type { SignupHandover } from "@/lib/signup-handover";
import { KEPT_ANSWERS_COOKIE, openingAnswers } from "@/lib/signup-kept-answers";
import { signupShopLooks } from "@/lib/signup-shop-looks";
import { SignupStage } from "@/app/(auth)/signup/signup-stage";

const router = { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({
        t: (key: string, vars?: Record<string, string | number>) => (vars ? `${key} ${Object.values(vars).join(" ")}` : key),
        language: "ar",
    }),
    useTextDir: () => "rtl",
}));
const signOut = vi.fn();
vi.mock("@/lib/supabase", () => ({ supabase: { auth: { signOut: (options?: unknown) => signOut(options) } } }));
const signInWithGoogle = vi.fn();
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => ({ signInWithGoogle }) }));
const sendSignupConfirmMail = vi.fn();
vi.mock("@/lib/signup-confirm-mail", () => ({ sendSignupConfirmMail: (email: string) => sendSignupConfirmMail(email) }));
vi.mock("@/components/auth/enter-new-shop", () => ({ EnterNewShop: ({ shopName }: { shopName: string }) => <p data-testid="entering">{shopName}</p> }));
vi.mock("@/components/auth/waiting-shop", () => ({ WaitingShop: () => null, WaitingShopCard: () => null }));
vi.mock("@/lib/fermi-pixel", () => ({ trackSignupComplete: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/lib/report-error", () => ({ reportError: vi.fn() }));
vi.mock("@/hooks/use-leaked-password", () => ({ useLeakedPassword: () => false }));
vi.mock("@/components/auth/auth-hero", () => ({ AuthHero: () => <div data-testid="promise" /> }));

const LOOKS = signupShopLooks("usefermi.com");
const EMPTY: SignupHandover = { name: "", phone: "", slug: null, sells: [], city: "" };
const NOON: SignupHandover = { name: "Noon", phone: "07701234567", slug: "noon", sells: ["clothing"], city: "" };
const GOOGLE: GoogleAtSignup = { offered: true, email: null, failed: false };
const fetchMock = vi.fn();
const taken = new Set<string>();
let signupAnswer: () => Promise<Response>;

const json = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const step = () => screen.getByTestId("signup-steps").dataset.step;
const next = () => fireEvent.submit(document.querySelector("form") as HTMLFormElement);
const type = (id: string, value: string) => fireEvent.change(document.getElementById(id) as HTMLElement, { target: { value } });
const open = (handover: SignupHandover = EMPTY, google: Partial<GoogleAtSignup> = {}, startId: string | null = null) =>
    render(<SignupStage handover={handover} startId={startId} google={{ ...GOOGLE, ...google }} looks={LOOKS} />);
const addressIsFree = () => waitFor(() => expect(screen.getByTestId("signup-store-address-line").dataset.state).toBe("available"));
/** The answers of a visitor who comes from usefermi.com, up to the button of the last question. */
async function answerAll() {
    open(NOON);
    await addressIsFree();
    type("signup-email", "a@b.co");
    type("signup-password", "a-long-password-9");
}
/** What the server says of a shop it made. */
const shopMade = (account: Record<string, unknown>) => {
    signupAnswer = () => json(201, { success: true, user_id: "u1", tenant_id: "t1", tenant_slug: "noon", wait_ticket: "ticket", ...account });
};
const callsTo = (address: string) => fetchMock.mock.calls.filter(([url]) => url === address);
const signupCalls = () => callsTo("/api/auth/signup");

beforeEach(() => {
    taken.clear();
    sessionStorage.clear();
    signOut.mockReset().mockResolvedValue({ error: null });
    sendSignupConfirmMail.mockReset().mockResolvedValue(null);
    signInWithGoogle.mockReset().mockResolvedValue({ error: null });
    router.replace.mockReset();
    router.push.mockReset();
    localStorage.clear();
    document.cookie = `${KEPT_ANSWERS_COOKIE}=; Path=/signup; Max-Age=0`;
    window.history.replaceState(null, "", "/signup");
    signupAnswer = () => json(409, { code: "slug_taken", suggestion: "noon-2" });
    fetchMock.mockReset();
    fetchMock.mockImplementation((url: string) => {
        if (url.startsWith("/api/auth/slug-available")) {
            const slug = new URL(url, "https://x.test").searchParams.get("slug") ?? "";
            return json(200, taken.has(slug) ? { available: false, reason: "taken", suggestion: `${slug}-2` } : { available: true });
        }
        if (url === "/api/auth/signup" || url === "/api/auth/signup/google") return signupAnswer();
        return json(200, {});
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() }));
    window.innerWidth = 1440;
    Element.prototype.scrollIntoView = vi.fn();
    HTMLImageElement.prototype.decode = vi.fn().mockResolvedValue(undefined);
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe("SignupStage", () => {
    it("asks one question at a time and does not move on without its answer", async () => {
        open();
        expect(step()).toBe("sells");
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
        expect(step()).toBe("phone");
        expect(document.activeElement?.id).toBe("signup-phone");
        type("signup-phone", "0770");
        next();
        expect(step()).toBe("phone");
        expect(screen.getByTestId("signup-phone-error").textContent).toContain("signup.err.phoneInvalid");
        type("signup-phone", "٠٧٧٠١٢٣٤٥٦٧");
        next();
        expect(step()).toBe("account");
        expect(signupCalls()).toHaveLength(0);
    });

    it("fills the side with ready shops from the first question, and puts the name on them", () => {
        open();
        const cinema = screen.getByTestId("signup-cinema");
        expect(cinema.dataset.scene).toBe("camp");
        expect(cinema.textContent).toContain("signup.film.ready");
        expect(screen.queryByTestId("promise")).toBeNull();
        fireEvent.click(screen.getByTestId("signup-sells-clothing"));
        next();
        type("signup-business-name", "Noon");
        expect(screen.getByTestId("signup-shop-name").textContent).toBe("Noon");
        expect(cinema.textContent).toContain("noon.usefermi.com");
        next();
        expect(screen.getByTestId("signup-shop-name").textContent).toBe("Noon");
    });

    it("on a phone keeps the shop itself over the question", async () => {
        window.innerWidth = 390;
        open(NOON);
        expect((await screen.findByTestId("new-shop-phone")).textContent).toContain("Noon");
        expect(screen.queryByTestId("signup-cinema")).toBeNull();
    });

    it("keeps every answer on the way back", () => {
        open();
        fireEvent.click(screen.getByTestId("signup-sells-clothing"));
        next();
        type("signup-business-name", "Noon");
        next();
        type("signup-phone", "07701234567");
        next();
        type("signup-email", "a@b.co");
        fireEvent.click(screen.getByTestId("signup-step-back"));
        expect(step()).toBe("phone");
        expect((document.getElementById("signup-phone") as HTMLInputElement).value).toBe("07701234567");
        fireEvent.click(screen.getByTestId("signup-step-back"));
        expect(step()).toBe("shop");
        next();
        next();
        expect((document.getElementById("signup-email") as HTMLInputElement).value).toBe("a@b.co");
    });

    it("opens on the one question usefermi.com has not asked", () => {
        open(NOON);
        expect(step()).toBe("account");
        expect((document.getElementById("signup-phone") as HTMLInputElement).value).toBe("07701234567");
        cleanup();
        open({ ...NOON, phone: "" });
        expect(step()).toBe("phone");
    });

    it("a mistake in an earlier answer opens its question again", async () => {
        await answerAll();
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
        open({ ...NOON, name: "" });
        type("signup-business-name", "Noon");
        await waitFor(() => expect(screen.getByTestId("signup-store-address-line").dataset.state).toBe("taken"));
        next();
        expect(step()).toBe("shop");
        expect(screen.getByTestId("signup-store-address")).toBeTruthy();
    });

    it("takes the new owner straight into the shop, with no email to look for first", async () => {
        shopMade({ signed_in: true });
        await answerAll();
        next();
        expect((await screen.findByTestId("entering")).textContent).toBe("Noon");
        // The session the answer brought stays, and the server mailed the link itself.
        expect(signOut).not.toHaveBeenCalled();
        expect(sendSignupConfirmMail).not.toHaveBeenCalled();
        expect(screen.queryByTestId("signup-waiting")).toBeNull();
    });

    it("a shop whose door did not open waits for the link the server mailed", async () => {
        shopMade({ signed_in: false, mail_sent: true });
        await answerAll();
        next();
        expect(await screen.findByTestId("signup-waiting")).toBeTruthy();
        expect(screen.queryByTestId("entering")).toBeNull();
        // Another account's session in this browser goes first.
        expect(signOut).toHaveBeenCalledTimes(1);
        expect(sendSignupConfirmMail).not.toHaveBeenCalled();
        expect(await screen.findByText(/^signup\.confirmResendIn /)).toBeTruthy();
    });

    it("mails the link from here when the server could not", async () => {
        shopMade({ signed_in: false, mail_sent: false });
        await answerAll();
        next();
        expect(await screen.findByTestId("signup-waiting")).toBeTruthy();
        expect(sendSignupConfirmMail.mock.calls).toEqual([["a@b.co"]]);
    });

    it("a refresh while the shop opens goes on into it", () => {
        sessionStorage.setItem("fermi.signup.opening", String(Date.now()));
        open();
        expect(router.replace.mock.calls).toEqual([["/orders"]]);
    });
});

describe("SignupStage and the number of someone who may leave", () => {
    const VISIT = "0b2d2f2e-7c1a-4d1e-9a55-0f6d5c1b2a3e";
    const saves = () => callsTo("/api/auth/signup/start").map(([, sent]) => JSON.parse(sent.body));

    it("saves it with the shop's answers on Next, once a visit, and never an email or a password", async () => {
        open({ ...NOON, phone: "" });
        await addressIsFree();
        expect(saves()).toEqual([]);
        type("signup-phone", "07701234567");
        next();
        expect(saves()).toEqual([{ id: expect.any(String), name: "Noon", phone: "07701234567", slug: "noon", sells: ["clothing"], city: "" }]);
        fireEvent.click(screen.getByTestId("signup-step-back"));
        type("signup-phone", "07801234567");
        next();
        expect(saves()).toHaveLength(2);
        expect(saves()[1]).toMatchObject({ id: saves()[0].id, phone: "07801234567" });
    });

    it("goes on without a number only by the button that says so, and saves nothing", () => {
        open({ ...NOON, phone: "" });
        next();
        expect(step()).toBe("phone");
        expect(screen.getByTestId("signup-phone-error").textContent).toContain("signup.err.phoneMissing");
        fireEvent.click(screen.getByTestId("signup-phone-skip"));
        expect(step()).toBe("account");
        expect(saves()).toEqual([]);
    });

    it("saves the number usefermi.com already asked for as the page opens", () => {
        open(NOON);
        expect(saves()).toHaveLength(1);
    });

    it("goes on with the visit of a come-back link, and tells the server which one ended in a shop", async () => {
        shopMade({ signed_in: true });
        open(NOON, {}, VISIT);
        expect(step()).toBe("account");
        expect(saves()).toMatchObject([{ id: VISIT }]);
        await addressIsFree();
        type("signup-email", "a@b.co");
        type("signup-password", "a-long-password-9");
        next();
        await screen.findByTestId("entering");
        expect(JSON.parse(signupCalls()[0]?.[1].body)).toMatchObject({ start_id: VISIT, contact_phone: "07701234567" });
        // The next sign-up from this tab is somebody else's.
        cleanup();
        open(NOON);
        expect(saves().at(-1).id).not.toBe(VISIT);
    });

    it("lets the owner go on when the save does not arrive", () => {
        fetchMock.mockImplementation((url: string) => (url === "/api/auth/signup/start" ? Promise.reject(new TypeError("offline")) : json(200, { available: true })));
        open({ ...NOON, phone: "" });
        type("signup-phone", "07701234567");
        next();
        expect(step()).toBe("account");
    });
});

describe("SignupStage with Google", () => {
    const button = () => screen.queryByTestId("signup-google");

    it("offers Google over the email and the password, on the last question", () => {
        open(NOON);
        expect(step()).toBe("account");
        expect(button()?.compareDocumentPosition(document.getElementById("signup-email") as HTMLElement)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(screen.queryByTestId("signup-google-account")).toBeNull();
    });

    it("does not where Google signs nobody in: the form alone is there", () => {
        open(NOON, { offered: false });
        expect(button()).toBeNull();
        expect(document.getElementById("signup-email")).toBeTruthy();
    });

    it("leaves for Google with every answer kept for the way back", async () => {
        window.history.replaceState(null, "", "/signup?name=Old&sells=perfume");
        open(NOON);
        type("signup-governorate", "البصرة");
        fireEvent.click(button() as HTMLElement);
        expect(signInWithGoogle.mock.calls).toEqual([["/signup?google=account", { pickAccount: false }]]);
        // The back button at Google must not bring the link's older answers back.
        expect(window.location.search).toBe("");
        const kept = document.cookie.split("; ").find((cookie) => cookie.startsWith(KEPT_ANSWERS_COOKIE))?.split("=")[1] ?? "";
        expect(openingAnswers({}, decodeURIComponent(kept))).toEqual({ ...NOON, city: "البصرة" });
        // The page is about to go: one press is enough.
        expect(button()).toHaveProperty("disabled", true);
        // Taken out of the browser's cache with the back button, it can be pressed again.
        fireEvent(window, Object.assign(new Event("pageshow"), { persisted: true }));
        expect(button()).toHaveProperty("disabled", false);
    });

    it("says so when Google does not open, and the form is still there", async () => {
        signInWithGoogle.mockResolvedValue({ error: { message: "no" } });
        open(NOON);
        fireEvent.click(button() as HTMLElement);
        expect((await screen.findByTestId("signup-google-problem")).textContent).toBe("signup.google.failed");
        expect(button()).toHaveProperty("disabled", false);
    });

    it("says so on the way back from a Google that let nobody in", () => {
        open(NOON, { failed: true });
        expect(screen.getByTestId("signup-google-problem").textContent).toBe("signup.google.failed");
        expect(button()).toBeTruthy();
    });

    it("comes back to the last question with the account, and asks for no email and no password", async () => {
        shopMade({ signed_in: true });
        open({ ...NOON, city: "البصرة" }, { email: "owner@gmail.com" });
        expect(step()).toBe("account");
        expect(screen.getByTestId("signup-google-account").textContent).toContain("owner@gmail.com");
        expect(button()).toBeNull();
        expect(document.getElementById("signup-email")).toBeNull();
        expect(document.getElementById("signup-password")).toBeNull();
        expect(screen.queryByText("pwreset.brandFooter")).toBeNull();
        // What the browser itself would send, with the page's code not there yet: enough to open the same page again.
        expect([...new FormData(document.querySelector("form") as HTMLFormElement)]).toEqual([["google", "account"]]);
        expect(screen.getByTestId("signup-terms")).toBeTruthy();

        await addressIsFree();
        next();
        expect((await screen.findByTestId("entering")).textContent).toBe("Noon");
        expect(signupCalls()).toEqual([]);
        const [[, sent]] = callsTo("/api/auth/signup/google");
        const body = JSON.parse(sent.body);
        expect(body).toMatchObject({ business_name: "Noon", business_types: ["clothing"], slug: "noon", contact_phone: "07701234567", city: "البصرة" });
        expect(body.terms_version).toBeTruthy();
        expect(body).not.toHaveProperty("email");
        expect(body).not.toHaveProperty("password");
        // The way in with Google is the one the login page points at next time.
        expect(localStorage.getItem("fermi:last-login-method")).toBe("google");
    });

    it("makes the shop at once, before the address has been checked: the server checks it again", async () => {
        shopMade({ signed_in: true });
        open(NOON, { email: "owner@gmail.com" });
        expect(screen.getByTestId("signup-store-address-line").dataset.state).toBe("checking");
        next();
        expect((await screen.findByTestId("entering")).textContent).toBe("Noon");
        expect(step()).toBe("account");
    });

    it("asks what is missing first when the account came before the shop's questions", () => {
        open(EMPTY, { email: "owner@gmail.com" });
        expect(step()).toBe("sells");
        fireEvent.click(screen.getByTestId("signup-sells-clothing"));
        next();
        type("signup-business-name", "Noon");
        next();
        expect(step()).toBe("phone");
        fireEvent.click(screen.getByTestId("signup-phone-skip"));
        expect(step()).toBe("account");
    });

    it("lets the owner take another email, and Google then asks which account", async () => {
        open(NOON, { email: "wrong@gmail.com" });
        fireEvent.click(screen.getByTestId("signup-google-change"));
        expect(screen.queryByTestId("signup-google-account")).toBeNull();
        expect(document.getElementById("signup-email")).toBeTruthy();
        expect(signOut.mock.calls).toEqual([[{ scope: "local" }]]);
        fireEvent.click(button() as HTMLElement);
        expect(signInWithGoogle).toHaveBeenCalledWith("/signup?google=account", { pickAccount: true });
    });

    it("puts the button back when the server finds nobody signed in", async () => {
        signupAnswer = () => json(401, { code: "google_gone" });
        open(NOON, { email: "owner@gmail.com" });
        await addressIsFree();
        next();
        expect((await screen.findByTestId("signup-google-problem")).textContent).toBe("signup.google.gone");
        expect(button()).toBeTruthy();
        expect(step()).toBe("account");
    });

    it("goes into the shop the account already has", async () => {
        signupAnswer = () => json(409, { code: "has_shop" });
        open(NOON, { email: "owner@gmail.com" });
        await addressIsFree();
        next();
        await waitFor(() => expect(router.push.mock.calls).toEqual([["/orders"]]));
    });

    it("does not open a phone's keyboard over the Google button", async () => {
        window.innerWidth = 390;
        open({ ...NOON, name: "" });
        type("signup-business-name", "Noon");
        await addressIsFree();
        next();
        next();
        expect(step()).toBe("account");
        expect(document.activeElement?.id).not.toBe("signup-email");
    });
});
