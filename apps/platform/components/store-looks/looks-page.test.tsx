import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";

const authedFetch = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
vi.mock("@/lib/authed-fetch", async (original) => ({
    ...(await original<typeof import("@/lib/authed-fetch")>()),
    authedFetch: (url: string, init?: RequestInit) => authedFetch(url, init),
}));
vi.mock("next/navigation", async () => ({
    useSearchParams: (await import("@/lib/testing/address")).useAddressParams,
}));
vi.mock("@/hooks/use-language", () => ({
    useLanguage: () => ({ t: (key: string) => key, language: "en" }),
    useTextDir: () => "ltr",
}));
const me = vi.hoisted(() => ({ role: "admin", allLooks: true }));
vi.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ user: { id: "u1" }, tenantId: "t1", role: me.role }) }));
vi.mock("@/hooks/use-tenant", () => ({
    useTenant: () => ({ data: { id: "t1", slug: "dijla", business_name: "Dijla" } }),
    useBusinessTypes: () => ["perfume"],
}));
vi.mock("@/hooks/use-plan-feature", () => ({ usePlanFeature: () => ({ allowed: me.allLooks, needs: "growth", plan: "starter" }) }));
vi.mock("@/hooks/use-storefront-url", () => ({ useStorefrontUrlState: () => ({ url: "https://dijla.shops.test", resolved: true }) }));
vi.mock("@/hooks/use-play-app", () => ({ usePlayApp: () => false }));
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));
vi.mock("@/hooks/use-toast", () => ({ toast }));
// It fetches its page ahead of the click, which is its own test's business.
vi.mock("@/components/layout/quiet-link", () => ({ QuietLink: (props: ComponentProps<"a">) => <a {...props} /> }));

import { lookShopPageShown } from "@scheniders/shared/look-shop";
import type { LookChangeReply, LookChangeRequest, LookChoice, ShopLooksReply, TriedLookReply } from "@/lib/look-switch/contract";
import { WALL_LOOKS } from "@/lib/look-shops/wall-looks";
import { supportWhatsAppLink } from "@/lib/support/whatsapp";
import { stubElementSize } from "@/lib/testing/element-size";
import { useSupportStore } from "@/store/use-support-store";
import { useUpgradeStore } from "@/store/use-upgrade-store";
import { LooksPage } from "./looks-page";

/** An open perfume shop in the sign-up look. */
const SHOP: ShopLooksReply = {
    status: { open: true, look: "scheniders_original", waiting: null, back: null, unpublished: false },
    trades: ["perfume"],
    free_look: "beauty",
    ordering: "product",
    product_path: "/products/envoy",
    colors: ["#f8dc1b"],
};
const TRIED: TriedLookReply = {
    url: "https://try-dijla.shops.test/open?key=k1&to=%2F",
    own: { words: 4, photos: 1 },
    leftovers: [],
    our_photos: 0,
    ordering: "cart",
};

/** What the server answers; each test says what is different about its shop. */
const server = {
    read: vi.fn<() => Promise<ShopLooksReply>>(),
    try: vi.fn<(choice: LookChoice) => Promise<TriedLookReply>>(),
    change: vi.fn<(wanted: LookChangeRequest) => Promise<LookChangeReply>>(),
    back: vi.fn<() => Promise<LookChangeReply>>(),
    /** Our support WhatsApp, as the help chat reads it. */
    whatsApp: vi.fn<() => string | null>(),
};
/** Choosing, or going back, leaves the shop like this. */
function leaves(step: "change" | "back", status: Partial<ShopLooksReply["status"]>, store_url: string | null = null) {
    const after = { ...SHOP.status, ...status };
    server[step].mockImplementation(async () => {
        server.read.mockResolvedValue({ ...SHOP, status: after });
        return { status: after, store_url };
    });
}
class Refused {
    constructor(
        readonly status: number,
        readonly error: string,
        readonly feature?: string,
    ) {}
}

// The window's code is fetched when a look first opens. Reading it here keeps a slow machine from timing that out.
beforeAll(() => import("./look-viewer"));
beforeEach(() => {
    vi.clearAllMocks();
    server.read.mockResolvedValue(SHOP);
    server.try.mockResolvedValue(TRIED);
    server.whatsApp.mockReturnValue(supportWhatsAppLink("07746128551", { name: "Dijla", displayId: 100123 }));
    authedFetch.mockImplementation(async (url, init) => {
        if (url === "/api/support") return Response.json({ success: true, data: { whatsapp: server.whatsApp() } });
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        const step = url.replace(/^\/api\/store-looks\/?/, "") || "read";
        try {
            const data = await server[step as "read" | "try" | "change" | "back"](body);
            return Response.json({ success: true, data });
        } catch (no) {
            if (!(no instanceof Refused)) throw no;
            return Response.json({ success: false, error: no.error, feature: no.feature }, { status: no.status });
        }
    });
    stubElementSize(1084, 900);
    window.history.replaceState(null, "", "/store/looks");
});
afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    me.role = "admin";
    me.allLooks = true;
    useUpgradeStore.getState().hide();
    useSupportStore.getState().close();
});

const open = () =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <LooksPage />
        </QueryClientProvider>,
    );
const press = (name: string, where = screen.getByRole("dialog")) => fireEvent.click(within(where).getByRole("button", { name }));
/** The looks on the wall, in its order. */
const wall = () => [...document.querySelectorAll<HTMLElement>(".look-card")];
const card = (look: string) => {
    const found = document.querySelector<HTMLElement>(`.look-card[data-look="${look}"]`);
    if (!found) throw new Error(`${look} is not on the wall`);
    return found;
};
const tagOf = (look: string) => card(look).querySelector("[data-tag]")?.getAttribute("data-tag") ?? null;
const readShop = () => waitFor(() => expect(tagOf("scheniders_original")).toBe("now"));

/** The window a look opens in, on the look's preview shop. */
async function openLook(look: string) {
    fireEvent.click(card(look));
    return screen.findByRole("dialog");
}
/** The frames on the stage: the page that stands, then the one that is coming. */
const frames = () => [...document.querySelectorAll<HTMLIFrameElement>(".looks-stage iframe")];
const shown = () => frames().map((f) => f.src);
/** The merchant's own shop in a look, dressed and standing. */
async function tryOn(look: string) {
    await openLook(look);
    press("looks.try");
    await waitFor(() => expect(shown()).toEqual([TRIED.url]));
    fireEvent.load(frames()[0]);
}

describe("the wall of looks", () => {
    it("starts with the looks drawn for the shop's trade, and marks the one it has", async () => {
        open();
        await readShop();
        expect(wall()).toHaveLength(WALL_LOOKS.length);
        expect(wall().slice(0, 3).map((c) => c.dataset.look)).toEqual(["t3_mist", "scheniders_signature", "scheniders_original"]);
        expect(tagOf("t3_mist")).toBe("suits");
        expect(tagOf("t1_boxes")).toBeNull();
    });

    it("moves no picture once the shop is read: a merchant may be about to press one", async () => {
        open();
        const first = wall().map((c) => c.dataset.look);
        await readShop();
        expect(wall().map((c) => c.dataset.look)).toEqual(first);
    });

    it("shows one kind of shop at a time", async () => {
        open();
        await readShop();
        press("looks.group.food", document.body);
        expect(wall().map((c) => c.dataset.look)).toEqual(WALL_LOOKS.filter((l) => l.group === "food").map((l) => l.id));
        press("looks.filter.suits", document.body);
        expect(wall().map((c) => c.dataset.look)).toEqual(["t3_mist", "scheniders_signature", "scheniders_original"]);
    });

    it("on a plan with one look, that one leads and the others say they are closed", async () => {
        me.allLooks = false;
        open();
        await readShop();
        await waitFor(() => expect(wall()[0].dataset.look).toBe("beauty"));
        const openOnes = wall().filter((c) => c.dataset.locked === undefined).map((c) => c.dataset.look);
        // The look a shop already has stays its own, whatever its plan.
        expect(openOnes).toEqual(["beauty", "scheniders_original"]);
        expect(screen.getByTestId("plan-locked-row-store.looks")).toBeTruthy();
    });

    it("says when the shop could not be read, and reads it again", async () => {
        server.read.mockRejectedValueOnce(new Refused(500, "internal"));
        open();
        fireEvent.click(within(await screen.findByRole("alert")).getByRole("button"));
        await readShop();
        expect(screen.queryByRole("alert")).toBeNull();
    });
});

describe("a look opened as a preview shop (Ali, 25 Dec)", () => {
    it("opens that look's own shop, changes nothing, and the browser's Back closes it", async () => {
        open();
        await readShop();
        await openLook("t1_boxes");
        expect(shown()).toEqual(["http://localhost:3001/s/preview-t1-boxes/"]);
        expect(window.location.search).toBe("?look=t1_boxes");

        window.history.back();
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(window.location.search).toBe("");
        expect(server.try).not.toHaveBeenCalled();
        expect(server.change).not.toHaveBeenCalled();
    });

    it("goes to its product and its order form, and keeps the page that stands until the next one does", async () => {
        open();
        await readShop();
        await openLook("t1_boxes");
        fireEvent.load(frames()[0]);
        press("looks.place.product");
        expect(shown()).toEqual(["http://localhost:3001/s/preview-t1-boxes/", "http://localhost:3001/s/preview-t1-boxes/products/ballet-flat"]);
        fireEvent.load(frames()[1]);
        expect(shown()).toEqual(["http://localhost:3001/s/preview-t1-boxes/products/ballet-flat"]);
        press("looks.place.order");
        expect(shown()[1]).toBe("http://localhost:3001/s/preview-t1-boxes/checkout");
    });

    it("follows a merchant who walks around in it, and the next look opens on the same kind of page", async () => {
        open();
        await readShop();
        const shop = await openLook("t1_boxes");
        const says = (path: string) => window.dispatchEvent(new MessageEvent("message", { data: lookShopPageShown(path), source: frames()[0].contentWindow }));
        const picked = () => within(shop).getByRole("group", { name: "looks.place" }).querySelector('[aria-pressed="true"]')?.textContent ?? null;
        says("/s/preview-t1-boxes/products/heels");
        await waitFor(() => expect(picked()).toBe("looks.place.product"));
        // Nothing was asked for again: they are there already.
        expect(shown()).toEqual(["http://localhost:3001/s/preview-t1-boxes/"]);

        press("looks.next");
        expect(window.location.search).toBe("?look=t1_lapis");
        expect(shown()).toEqual(["http://localhost:3001/s/preview-t1-lapis/products/turquoise-ring"]);
        expect(picked()).toBe("looks.place.product");
        // Still one step from the wall, however many looks were opened after the first.
        window.history.back();
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("someone of the team looks around and cannot choose; the shop's looks are not asked for", async () => {
        me.role = "orders";
        open();
        const shop = await openLook("t1_boxes");
        expect(within(shop).getByText("looks.admin")).toBeTruthy();
        expect(within(shop).queryByRole("button", { name: "looks.try" })).toBeNull();
        expect(screen.queryByText("looks.ask.go")).toBeNull();
        expect(authedFetch).not.toHaveBeenCalled();
    });
});

describe("the merchant's own shop in a look", () => {
    it("is dressed when asked for, once, and opens in the look", async () => {
        open();
        await readShop();
        await tryOn("t1_boxes");
        expect(server.try.mock.calls).toEqual([[{ look: "t1_boxes" }]]);
        expect(window.location.search).toBe("?look=t1_boxes&shop=mine");
        // Its own product, on the page of the shop that opens with the key.
        press("looks.place.product");
        expect(new URL(shown()[1]).searchParams.get("to")).toBe("/products/envoy");
        expect(server.try).toHaveBeenCalledTimes(1);
    });

    it("wears the look its address names, for a link from a preview shop's own line", async () => {
        window.history.replaceState(null, "", "/store/looks?look=t2_volt&shop=mine");
        open();
        await waitFor(() => expect(server.try.mock.calls).toEqual([[{ look: "t2_volt" }]]));
    });

    it("keeps the shop's own colours from one look to the next, once asked", async () => {
        open();
        await readShop();
        await tryOn("t1_boxes");
        press("looks.colors.mine");
        await waitFor(() => expect(server.try.mock.lastCall).toEqual([{ look: "t1_boxes", keep_colors: true }]));
        press("looks.next");
        await waitFor(() => expect(server.try.mock.lastCall).toEqual([{ look: "t1_lapis", keep_colors: true }]));
    });

    it("cannot be chosen before what was asked for last stands on the stage", async () => {
        open();
        await readShop();
        await tryOn("t1_boxes");
        const choose = () => screen.getByRole<HTMLButtonElement>("button", { name: "looks.choose" });
        await waitFor(() => expect(choose().disabled).toBe(false));

        let dressed: (reply: TriedLookReply) => void = () => {};
        server.try.mockReturnValueOnce(new Promise((resolve) => (dressed = resolve)));
        press("looks.colors.mine");
        await waitFor(() => expect(choose().disabled).toBe(true));
        dressed(TRIED);
        await waitFor(() => expect(choose().disabled).toBe(false));
    });

    it("shows the parts the look has no place for, and hides one when asked", async () => {
        const part = { id: "home/quiz_1", page_id: "home" as const, name_i18n: { en: "Quiz" }, words: null, photo: null, on: true };
        server.try.mockResolvedValue({ ...TRIED, leftovers: [part] });
        open();
        await readShop();
        await tryOn("t1_boxes");
        fireEvent.click(await screen.findByRole("switch", { name: "Quiz" }));
        await waitFor(() => expect(server.try.mock.lastCall).toEqual([{ look: "t1_boxes", keep_colors: undefined, parts: { "home/quiz_1": false } }]));
    });

    it("stands beside the shop as it is now, and is not loaded again for it", async () => {
        open();
        await readShop();
        await tryOn("t1_boxes");
        const [mine] = frames();
        press("looks.view.compare");
        const [still, before] = frames();
        expect(still).toBe(mine);
        expect(before.src).toBe("https://dijla.shops.test/?sb_quiet=1");
        // The line between them goes where it is dragged.
        const line = screen.getByRole("slider", { name: "looks.compare.slide" });
        fireEvent.change(line, { target: { value: "80" } });
        expect(line.parentElement?.style.getPropertyValue("--cut")).toBe("80%");
    });

    it("says when it could not be dressed, and tries again", async () => {
        server.try.mockRejectedValueOnce(new Refused(500, "internal"));
        open();
        await readShop();
        await openLook("t1_boxes");
        press("looks.try");
        await screen.findByText("looks.error.try");
        press("orders.ui.tryAgain");
        await waitFor(() => expect(shown()).toEqual([TRIED.url]));
        expect(screen.queryByText("looks.error.try")).toBeNull();
    });

    it("on a plan with one look, another can be tried on and not chosen", async () => {
        me.allLooks = false;
        open();
        await readShop();
        await tryOn("t1_boxes");
        const shop = screen.getByRole("dialog");
        expect(within(shop).queryByRole("button", { name: "looks.choose" })).toBeNull();
        fireEvent.click(within(shop).getByTestId("plan-locked-row-store.looks"));
        expect(useUpgradeStore.getState().feature).toBe("store.looks");
    });
});

describe("choosing a look", () => {
    const FRESH = "https://dijla.shops.test/open?key=k2&to=%2F";
    const chooseBoxes = async (how = "looks.choose") => {
        open();
        await readShop();
        await tryOn("t1_boxes");
        const button = await screen.findByRole<HTMLButtonElement>("button", { name: how });
        await waitFor(() => expect(button.disabled).toBe(false));
        fireEvent.click(button);
    };

    it("puts it on the shop for its customers, and the old one comes back in one tap", async () => {
        leaves("change", { look: "t1_boxes", back: { look: "scheniders_original" } }, FRESH);
        leaves("back", {}, FRESH);
        await chooseBoxes();
        await screen.findByText("looks.done");
        expect(server.change.mock.calls).toEqual([[{ look: "t1_boxes", how: "live" }]]);
        // The shop, past the copy its server still keeps for a minute.
        expect(screen.getByRole("link", { name: "looks.done.open" }).getAttribute("href")).toBe(FRESH);
        expect(tagOf("t1_boxes")).toBe("now");

        press("looks.done.back");
        await readShop();
        expect(server.back).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
        expect(tagOf("t1_boxes")).toBeNull();
    });

    it("keeps it in the editor when the merchant wants to edit it first", async () => {
        leaves("change", { waiting: "t1_boxes", back: { look: "scheniders_original" } });
        await chooseBoxes("looks.choose.draft");
        await screen.findByText("looks.saved");
        expect(server.change.mock.calls).toEqual([[{ look: "t1_boxes", how: "draft" }]]);
        expect(tagOf("scheniders_original")).toBe("now");
        expect(tagOf("t1_boxes")).toBe("waiting");
        expect(screen.getByRole("link", { name: "looks.saved.go" }).getAttribute("href")).toBe("/store/edit");
    });

    it("a shop nobody has seen yet only ever gets it in the editor, and has no before to stand beside", async () => {
        server.read.mockResolvedValue({ ...SHOP, status: { ...SHOP.status, open: false } });
        leaves("change", { open: false, look: "t1_boxes", back: { look: "scheniders_original" } });
        await chooseBoxes();
        await screen.findByText("looks.saved.closed");
        expect(server.change.mock.calls).toEqual([[{ look: "t1_boxes", how: "draft" }]]);
        expect(screen.queryByRole("button", { name: "looks.view.compare" })).toBeNull();
        expect(document.querySelector('iframe[title="looks.now.frame"]')).toBeNull();
    });

    it("says the shop was edited elsewhere meanwhile, and stays on the look", async () => {
        server.change.mockRejectedValue(new Refused(409, "draft_changed"));
        await chooseBoxes();
        await waitFor(() => expect(toast.error).toHaveBeenCalledWith("looks.error.moved"));
        expect(screen.getByRole("button", { name: "looks.choose" })).toBeTruthy();
        expect(tagOf("scheniders_original")).toBe("now");
    });

    it("leads to the plans when the server says the plan does not open it", async () => {
        server.change.mockRejectedValue(new Refused(403, "plan_feature_locked", "store.looks"));
        await chooseBoxes();
        await waitFor(() => expect(useUpgradeStore.getState().feature).toBe("store.looks"));
        expect(toast.error).not.toHaveBeenCalled();
    });
});

describe("a look in another colour, or changed (Ali, 25 Dec)", () => {
    /** What the button writes to us, once our number is read. */
    const writes = async (where: HTMLElement) => {
        const link = await within(where).findByRole("link", { name: "looks.ask.go" });
        return new URL(link.getAttribute("href") ?? "").searchParams.get("text");
    };

    it("is ours to arrange: the button writes to us with the shop and the look already named", async () => {
        open();
        await readShop();
        expect(await writes(document.body)).toBe("هلا، أنا من متجر «Dijla» رقم 100123. أريد ترتبولي شكل متجري: ");
        const shop = await openLook("t3_mist");
        const mist = "هلا، أنا من متجر «Dijla» رقم 100123. عاجبني شكل «بخّة» وأريد أغيّر بيه: ";
        expect(await writes(shop)).toBe(mist);
        // The same beside the merchant's own shop in the look.
        press("looks.try");
        await within(shop).findByRole("button", { name: "looks.colors.mine" });
        expect(await writes(shop)).toBe(mist);
    });

    it("with no number of ours to write to, opens the help chat, once the look is out of its way", async () => {
        server.whatsApp.mockReturnValue(null);
        open();
        await readShop();
        await openLook("t3_mist");
        press("looks.ask.go");
        expect(useSupportStore.getState().isOpen).toBe(true);
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });
});

describe("the look the shop has", () => {
    it("opens on the shop itself, live, with nothing to choose", async () => {
        open();
        await readShop();
        const shop = await openLook("scheniders_original");
        expect(shown()).toEqual(["https://dijla.shops.test/?sb_quiet=1"]);
        expect(within(shop).getByText("looks.is.now")).toBeTruthy();
        expect(within(shop).queryByRole("button", { name: "looks.choose" })).toBeNull();
        expect(server.try).not.toHaveBeenCalled();
    });

    it("a look waiting in the editor is finished there, or dropped from the wall", async () => {
        server.read.mockResolvedValue({ ...SHOP, status: { ...SHOP.status, waiting: "t1_boxes", back: { look: "scheniders_original" } } });
        leaves("back", {});
        open();
        await readShop();
        const now = screen.getByRole("complementary", { name: "looks.now" });
        expect(within(now).getByRole("link", { name: "looks.waiting.go" }).getAttribute("href")).toBe("/store/edit");
        press("looks.waiting.drop", now);
        await waitFor(() => expect(tagOf("t1_boxes")).toBeNull());
        expect(server.back).toHaveBeenCalledTimes(1);
    });
});
