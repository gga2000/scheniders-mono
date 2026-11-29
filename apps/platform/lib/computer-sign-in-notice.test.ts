import { beforeEach, describe, expect, it, vi } from "vitest";

const resolveActiveTenant = vi.fn();
const sendPlatformTemplate = vi.fn();
const reportOrderError = vi.fn();
const tenantRead = vi.fn();

vi.mock("@/lib/auth/resolve-active-tenant", () => ({ resolveActiveTenant: (...args: unknown[]) => resolveActiveTenant(...args) }));
vi.mock("@/lib/interakt", () => ({ sendPlatformTemplate: (...args: unknown[]) => sendPlatformTemplate(...args) }));
vi.mock("@/lib/order-telemetry", () => ({ reportOrderError: (...args: unknown[]) => reportOrderError(...args) }));

import { PLATFORM_WHATSAPP_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { baghdadClock, noticePlace, sendComputerSignInNotice } from "./computer-sign-in-notice";

const USER = "a0000000-0000-4000-8000-000000000001";
const TENANT = "b0000000-0000-4000-8000-000000000002";
const filters: [string, unknown][] = [];

// The one query the notice makes: the shop's contact phone, by its id.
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

beforeEach(() => {
    vi.clearAllMocks();
    filters.length = 0;
    resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: TENANT, role: "owner", platformAdmin: false, readOnly: false });
    tenantRead.mockResolvedValue({ data: { contact_phone: "0770 123 4567" }, error: null });
    sendPlatformTemplate.mockResolvedValue({ success: true, messageId: "m1" });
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
        expect(noticePlace(null, "IQ")).toBe("العراق");
        expect(noticePlace(null, null)).toBe("مكان ما نعرفه");
    });
});

describe("sendComputerSignInNotice", () => {
    it("sends the owner's mobile the notice with the place and the Baghdad time", async () => {
        await sendComputerSignInNotice(admin, notice);
        expect(filters).toEqual([["tenants.id", TENANT]]);
        expect(sendPlatformTemplate).toHaveBeenCalledWith({
            phone: "07701234567",
            template: PLATFORM_WHATSAPP_TEMPLATES.computerSignInNotice,
            bodyValues: ["بغداد", "4:21 العصر"],
            label: "computer-sign-in-notice",
        });
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("reports a message that did not go", async () => {
        sendPlatformTemplate.mockResolvedValue({ success: false, error: "Template not found" });
        await sendComputerSignInNotice(admin, notice);
        expect(reportOrderError).toHaveBeenCalledWith(
            expect.objectContaining({ message: "Computer sign-in notice not sent: Template not found" }),
            { operation: "computer-sign-in-notice", tenantId: TENANT },
        );
    });

    it("reports a shop with no owner mobile, and sends nothing", async () => {
        tenantRead.mockResolvedValue({ data: { contact_phone: null }, error: null });
        await sendComputerSignInNotice(admin, notice);
        expect(sendPlatformTemplate).not.toHaveBeenCalled();
        expect(reportOrderError).toHaveBeenCalledWith(expect.any(Error), { operation: "computer-sign-in-notice", tenantId: TENANT });
    });

    it("reports an account with no shop, and sends nothing", async () => {
        resolveActiveTenant.mockResolvedValue({ ok: false, error: "No active tenant", status: 400 });
        await sendComputerSignInNotice(admin, notice);
        expect(sendPlatformTemplate).not.toHaveBeenCalled();
        expect(reportOrderError).toHaveBeenCalledWith(expect.any(Error), { operation: "computer-sign-in-notice" });
    });

    it("tells no shop owner about platform staff", async () => {
        resolveActiveTenant.mockResolvedValue({ ok: true, tenantId: TENANT, role: "super_admin", platformAdmin: true, readOnly: false });
        await sendComputerSignInNotice(admin, notice);
        expect(tenantRead).not.toHaveBeenCalled();
        expect(sendPlatformTemplate).not.toHaveBeenCalled();
        expect(reportOrderError).not.toHaveBeenCalled();
    });

    it("throws when the shop cannot be read, for the caller to report", async () => {
        tenantRead.mockResolvedValue({ data: null, error: { message: "timeout" } });
        await expect(sendComputerSignInNotice(admin, notice)).rejects.toThrow("shop not read (timeout)");
        expect(sendPlatformTemplate).not.toHaveBeenCalled();
    });
});
