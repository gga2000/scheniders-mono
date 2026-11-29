import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const resolveActiveTenant = vi.fn();
const sendPlatformTemplate = vi.fn();
const reportOrderError = vi.fn();
const loadSignupWhatsApp = vi.fn();
const consumeRateLimit = vi.fn();
const tenantRead = vi.fn();

vi.mock("@/lib/auth/resolve-active-tenant", () => ({ resolveActiveTenant: (...args: unknown[]) => resolveActiveTenant(...args) }));
vi.mock("@/lib/interakt", () => ({ sendPlatformTemplate: (...args: unknown[]) => sendPlatformTemplate(...args) }));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));
vi.mock("@/lib/signup-phone-code", () => ({ loadSignupWhatsApp: (...args: unknown[]) => loadSignupWhatsApp(...args) }));
vi.mock("@/lib/rate-limit", () => ({ consumeRateLimit: (...args: unknown[]) => consumeRateLimit(...args) }));

import { PLATFORM_WHATSAPP_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import {
    NOTICE_LIMIT,
    NOTICE_WINDOW_SECONDS,
    baghdadClock,
    deliverComputerSignInNotice,
    noticePlace,
    planComputerSignInNotice,
    type PlannedNotice,
} from "./computer-sign-in-notice";

const USER = "a0000000-0000-4000-8000-000000000001";
const TENANT = "b0000000-0000-4000-8000-000000000002";
const filters: [string, unknown][] = [];

// The one query the plan makes itself: the shop's contact phone, by its id.
const admin = {
    from: (table: string) => ({
        select: () => ({
            eq: (column: string, value: unknown) => {
                filters.push([`${table}.${column}`, value]);
                return { maybeSingle: () => tenantRead() };
            },
        }),
    }),
} as unknown as ReturnType<typeof createSupabaseServiceClient>;

// 13:21 UTC is 16:21 in Baghdad.
const AT = new Date("2026-11-29T13:21:00Z");
const notice = { userId: USER, city: "Baghdad", country: "IQ", at: AT };
const planned: PlannedNotice = { tenantId: TENANT, phone: "07701234567", bodyValues: ["بغداد", "4:21 العصر"] };
const switches = (signInNotice: boolean) => ({ phone_code: false, welcome: false, welcome_video_url: null, sign_in_notice: signInNotice });
const allowed = { allowed: true, remaining: 2, resetAt: null, retryAfterSeconds: 0 };

beforeEach(() => {
    vi.clearAllMocks();
    filters.length = 0;
    loadSignupWhatsApp.mockResolvedValue(switches(true));
    resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: TENANT, role: "owner", platformAdmin: false, readOnly: false });
    tenantRead.mockResolvedValue({ data: { contact_phone: "0770 123 4567" }, error: null });
    consumeRateLimit.mockResolvedValue(allowed);
    sendPlatformTemplate.mockResolvedValue({ success: true, messageId: "m1" });
    vi.spyOn(console, "info").mockImplementation(() => undefined);
});
afterEach(() => {
    vi.restoreAllMocks();
});

describe("baghdadClock", () => {
    it("says the Baghdad time the way the notice does", () => {
        expect(baghdadClock(AT)).toBe("4:21 العصر");
        expect(baghdadClock(new Date("2026-11-29T05:05:00Z"))).toBe("8:05 الصبح");
        expect(baghdadClock(new Date("2026-11-29T09:30:00Z"))).toBe("12:30 الظهر");
        expect(baghdadClock(new Date("2026-11-29T16:00:00Z"))).toBe("7:00 المسا");
        expect(baghdadClock(new Date("2026-11-29T21:15:00Z"))).toBe("12:15 بالليل");
    });
});

describe("noticePlace", () => {
    it("names the city in Arabic, the country abroad, or says it is not known", () => {
        expect(noticePlace("Baghdad", "IQ")).toBe("بغداد");
        expect(noticePlace("Mosul", "IQ")).toBe("الموصل");
        expect(noticePlace(null, "IQ")).toBe("العراق");
        expect(noticePlace(null, null)).toBe("مكان ما نعرفه");
    });
});

describe("planComputerSignInNotice", () => {
    it("is off until staff switch it on, and then reads nothing else", async () => {
        loadSignupWhatsApp.mockResolvedValue(switches(false));
        expect(await planComputerSignInNotice(admin, notice)).toBeNull();
        expect(resolveActiveTenant).not.toHaveBeenCalled();
        expect(tenantRead).not.toHaveBeenCalled();
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("names the owner's mobile of the shop the account opens, with the place and the Baghdad time", async () => {
        expect(await planComputerSignInNotice(admin, notice)).toEqual(planned);
        expect(resolveActiveTenant).toHaveBeenCalledWith(USER);
        expect(filters).toEqual([["tenants.id", TENANT]]);
    });

    it("plans nothing, quietly, for a shop with no owner mobile, an account with no shop, or platform staff", async () => {
        tenantRead.mockResolvedValue({ data: { contact_phone: null }, error: null });
        expect(await planComputerSignInNotice(admin, notice)).toBeNull();
        tenantRead.mockResolvedValue({ data: { contact_phone: "12345" }, error: null });
        expect(await planComputerSignInNotice(admin, notice)).toBeNull();
        resolveActiveTenant.mockResolvedValue({ ok: false, error: "No active tenant", status: 400 });
        expect(await planComputerSignInNotice(admin, notice)).toBeNull();
        resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: TENANT, role: "super_admin", platformAdmin: true, readOnly: false });
        tenantRead.mockClear();
        expect(await planComputerSignInNotice(admin, notice)).toBeNull();
        expect(tenantRead).not.toHaveBeenCalled();
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("throws when the switch or the shop cannot be read, for the caller to report", async () => {
        tenantRead.mockResolvedValue({ data: null, error: { message: "timeout" } });
        await expect(planComputerSignInNotice(admin, notice)).rejects.toThrow("shop not read (timeout)");
        loadSignupWhatsApp.mockRejectedValue(new Error("Signup WhatsApp settings read failed: down"));
        await expect(planComputerSignInNotice(admin, notice)).rejects.toThrow("settings read failed");
    });
});

describe("deliverComputerSignInNotice", () => {
    it("spends the number's and the shop's hourly limit, then sends the template", async () => {
        await deliverComputerSignInNotice(planned);
        expect(consumeRateLimit.mock.calls).toEqual([
            ["computer-sign-in-notice:phone:07701234567", NOTICE_LIMIT, NOTICE_WINDOW_SECONDS],
            [`computer-sign-in-notice:tenant:${TENANT}`, NOTICE_LIMIT, NOTICE_WINDOW_SECONDS],
        ]);
        expect(NOTICE_LIMIT).toBe(3);
        expect(NOTICE_WINDOW_SECONDS).toBe(3600);
        expect(sendPlatformTemplate).toHaveBeenCalledWith({
            phone: "07701234567",
            template: PLATFORM_WHATSAPP_TEMPLATES.computerSignInNotice,
            bodyValues: ["بغداد", "4:21 العصر"],
            label: "computer-sign-in-notice",
        });
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("over the number's or the shop's limit, sends nothing and only logs a line", async () => {
        consumeRateLimit.mockResolvedValueOnce({ ...allowed, allowed: false, remaining: 0 });
        await deliverComputerSignInNotice(planned);
        consumeRateLimit.mockResolvedValueOnce(allowed).mockResolvedValueOnce({ ...allowed, allowed: false, remaining: 0 });
        await deliverComputerSignInNotice(planned);
        expect(sendPlatformTemplate).not.toHaveBeenCalled();
        expect(console.info).toHaveBeenCalledTimes(2);
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("a limiter that cannot answer sends nothing and is reported", async () => {
        consumeRateLimit.mockResolvedValue({ ...allowed, error: "rate limiter returned no row" });
        await deliverComputerSignInNotice(planned);
        expect(sendPlatformTemplate).not.toHaveBeenCalled();
        expect(reportOrderError).toHaveBeenCalledWith(
            expect.objectContaining({ message: expect.stringContaining("rate limiter unavailable") }),
            { operation: "computer-sign-in-notice", tenantId: TENANT },
        );
    });

    it("reports a message WhatsApp did not take", async () => {
        sendPlatformTemplate.mockResolvedValue({ success: false, error: "Template not found" });
        await deliverComputerSignInNotice(planned);
        expect(reportOrderError).toHaveBeenCalledWith(
            expect.objectContaining({ message: "Computer sign-in notice not sent: Template not found" }),
            { operation: "computer-sign-in-notice", tenantId: TENANT },
        );
    });
});
