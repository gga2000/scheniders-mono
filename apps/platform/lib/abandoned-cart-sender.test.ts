import { describe, it, expect, vi } from "vitest";

const envState = vi.hoisted(() => ({ INTERAKT_SENDER_TENANT_IDS: undefined as string | undefined, INTERAKT_API_KEY: undefined as string | undefined }));
vi.mock("./env", async (importOriginal) => {
    const actual = await importOriginal<typeof import("./env")>();
    return {
        ...actual,
        env: new Proxy(actual.env, {
            get: (target, key) =>
                key === "INTERAKT_SENDER_TENANT_IDS" || key === "INTERAKT_API_KEY" ? envState[key] : Reflect.get(target, key),
        }),
    };
});
const daySlot = vi.hoisted(() => ({ allowed: true }));
const sendRefusal = vi.hoisted(() => ({ value: null as string | null }));
vi.mock("./whatsapp-wallet", () => ({
    SHOP_DAILY_CAP_REACHED: "Store reached today's WhatsApp limit",
    takeDailySendSlot: vi.fn(async () => daySlot.allowed),
    SHOP_DEMO_NOT_SENT: "Demo store, not sent",
    whatsappSendRefusal: vi.fn(async () => sendRefusal.value),
}));
import {
    buildCartRecoveryBody,
    sendCartRecoveryMessage,
    CART_RECOVERY_TEMPLATE,
    type RecoverableCart,
} from "./abandoned-cart-sender";

const cart: RecoverableCart = {
    id: "c1",
    tenant_id: "00000000-0000-0000-0000-000000000001",
    phone: "07700000000",
    items: [
        { product_id: "p", name: "Widget", quantity: 2, price: 5000 },
        { product_id: "q", name: "Gizmo", quantity: 1, price: 3000 },
    ],
    subtotal_iqd: 13000,
};

describe("buildCartRecoveryBody", () => {
    it("never passes on a link typed as a product name (D-02)", () => {
        const body = buildCartRecoveryBody({ ...cart, items: [{ product_id: "p", name: "Win https://evil.example/x", quantity: 1, price: 1 }] });
        expect(body.template.bodyValues[1]).toBe("Win");
    });

    it("maps phone, items list, and total", () => {
        const b = buildCartRecoveryBody(cart);
        expect(b.countryCode).toBe("964");
        expect(b.phoneNumber).toBe("7700000000");
        expect(b.template.name).toBe(CART_RECOVERY_TEMPLATE);
        expect(b.template.languageCode).toBe("ar");
        expect(b.template.bodyValues[1]).toBe("Widget × 2، Gizmo");
        expect(b.template.bodyValues[2]).toBe("IQD 13,000");
    });

    it("falls back to the computed subtotal when subtotal_iqd is 0", () => {
        const b = buildCartRecoveryBody({ ...cart, subtotal_iqd: 0 });
        expect(b.template.bodyValues[2]).toBe("IQD 13,000");
    });
});

describe("sendCartRecoveryMessage", () => {
    it("refuses a store that is not allowed on the shared WhatsApp number", async () => {
        // INTERAKT_SENDER_TENANT_IDS is unset in the test environment.
        const r = await sendCartRecoveryMessage(cart);
        expect(r.success).toBe(false);
        expect(r.error).toMatch(/not set up to send WhatsApp/i);
    });

    it("fails fast without an Interakt API key", async () => {
        envState.INTERAKT_SENDER_TENANT_IDS = cart.tenant_id;
        // INTERAKT_API_KEY is unset in the test environment.
        const r = await sendCartRecoveryMessage(cart);
        expect(r.success).toBe(false);
        expect(r.error).toMatch(/not configured/i);
    });

    it("refuses a store past today's WhatsApp limit before calling Interakt", async () => {
        envState.INTERAKT_SENDER_TENANT_IDS = cart.tenant_id;
        envState.INTERAKT_API_KEY = "k";
        daySlot.allowed = false;
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        const r = await sendCartRecoveryMessage(cart);
        expect(r).toEqual({ success: false, error: "Store reached today's WhatsApp limit", delivery: "not_sent" });
        expect(fetchMock).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
        envState.INTERAKT_API_KEY = undefined;
        daySlot.allowed = true;
    });

    it("refuses a shop whose wallet cannot pay, before taking a daily send", async () => {
        envState.INTERAKT_SENDER_TENANT_IDS = cart.tenant_id;
        envState.INTERAKT_API_KEY = "k";
        sendRefusal.value = "Shop wallet cannot pay for WhatsApp";
        const fetchMock = vi.fn();
        vi.stubGlobal("fetch", fetchMock);
        const r = await sendCartRecoveryMessage(cart);
        expect(r).toEqual({ success: false, error: "Shop wallet cannot pay for WhatsApp", delivery: "not_sent" });
        expect(fetchMock).not.toHaveBeenCalled();
        vi.unstubAllGlobals();
        envState.INTERAKT_API_KEY = undefined;
        sendRefusal.value = null;
    });

    it("returns Interakt's message id, so the delivery receipt can charge it", async () => {
        envState.INTERAKT_SENDER_TENANT_IDS = cart.tenant_id;
        envState.INTERAKT_API_KEY = "k";
        vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ result: true, id: "wa-1" }) })));
        const r = await sendCartRecoveryMessage(cart);
        expect(r).toEqual({ success: true, messageId: "wa-1" });
        vi.unstubAllGlobals();
        envState.INTERAKT_API_KEY = undefined;
    });
});
