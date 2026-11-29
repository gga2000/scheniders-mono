// =====================================================================
// The WhatsApp notice after a computer signs in by QR (security audit A-02)
// =====================================================================
// «دخل واحد لمتجرك من حاسبة، بغداد، 4:21 العصر. مو انت؟ افتح التطبيق واطلع
// من كل الأجهزة.» goes to the shop owner's number (tenants.contact_phone,
// the mobile typed at signup) from Fermi's own WhatsApp number, once the
// computer has its session. Template:
// PLATFORM_WHATSAPP_TEMPLATES.computerSignInNotice.
//
// Off until staff switch it on in the console (admin_settings
// "signup_whatsapp", sign_in_notice), like the other platform templates.
// Who to tell is settled before the computer gets its answer, while the
// account's shop is still the one it approved from; only the send runs
// after the answer (`after`), so WhatsApp never holds up the sign-in.
//
// contact_phone is typed by the owner and not always proven, and the QR loop
// can be run by a script, so each number and each shop gets at most
// NOTICE_LIMIT notices an hour; a broken limiter sends nothing.
// =====================================================================

import { normalizeIraqiMobile } from "@scheniders/shared";
import { PLATFORM_WHATSAPP_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import { resolveActiveTenant } from "@/lib/auth/resolve-active-tenant";
import { describePlace } from "@/lib/computer-sign-in";
import { sendPlatformTemplate } from "@/lib/interakt";
import { reportOrderError } from "@/lib/order-telemetry";
import { consumeRateLimit } from "@/lib/rate-limit";
import { loadSignupWhatsApp } from "@/lib/signup-phone-code";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

const OPERATION = "computer-sign-in-notice";

/** Notices per recipient number, and per shop, in NOTICE_WINDOW_SECONDS. */
export const NOTICE_LIMIT = 3;
export const NOTICE_WINDOW_SECONDS = 60 * 60;

/** The notice is in Arabic, like the template it fills. */
const NOTICE_LANGUAGE = "ar";
const UNKNOWN_PLACE = "مكان ما نعرفه";

const BAGHDAD_CLOCK = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Baghdad",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
});

function clockPart(parts: Intl.DateTimeFormatPart[], type: "hour" | "minute"): string {
    const part = parts.find((p) => p.type === type);
    if (!part) throw new Error(`Baghdad clock has no ${type}`);
    return part.value;
}

/** The part of the day an Iraqi says after the hour: "4:21 العصر". */
function dayPart(hour: number): string {
    if (hour >= 5 && hour < 12) return "الصبح";
    if (hour >= 12 && hour < 15) return "الظهر";
    if (hour >= 15 && hour < 18) return "العصر";
    if (hour >= 18 && hour < 21) return "المسا";
    return "بالليل";
}

/** Baghdad wall-clock time on a 12-hour clock with Latin digits: "4:21 العصر". */
export function baghdadClock(at: Date): string {
    const parts = BAGHDAD_CLOCK.formatToParts(at);
    const hour = Number(clockPart(parts, "hour"));
    const twelve = hour % 12 === 0 ? 12 : hour % 12;
    return `${twelve}:${clockPart(parts, "minute")} ${dayPart(hour)}`;
}

/** Where the computer signed in from, as the notice says it: "بغداد", "Istanbul، تركيا". */
export function noticePlace(city: string | null, country: string | null): string {
    return describePlace(city, country, NOTICE_LANGUAGE) ?? UNKNOWN_PLACE;
}

export interface ComputerSignInNotice {
    /** The account the computer was signed in as. */
    userId: string;
    city: string | null;
    country: string | null;
    /** When the computer received its session. */
    at: Date;
}

/** A notice that is due: who gets it and what it says. */
export interface PlannedNotice {
    tenantId: string;
    phone: string;
    bodyValues: [place: string, time: string];
}

/**
 * Whether a notice is due, and to whom, read before the computer is answered.
 * Nothing is due while the console's switch is off, for platform staff (they
 * act in other people's shops, so no shop owner is told), for an account with
 * no shop, or for a shop with no owner mobile. Throws only when the switch or
 * the shop cannot be read; the caller reports that.
 */
export async function planComputerSignInNotice(admin: ServiceClient, notice: ComputerSignInNotice): Promise<PlannedNotice | null> {
    const settings = await loadSignupWhatsApp(admin);
    if (!settings.sign_in_notice) return null;

    const active = await resolveActiveTenant(notice.userId);
    if (!active.ok || active.platformAdmin) return null;

    const { data: tenant, error } = await admin.from("tenants").select("contact_phone").eq("id", active.tenantId).maybeSingle();
    if (error) throw new Error(`Computer sign-in notice: shop not read (${error.message})`);
    const phone = normalizeIraqiMobile(tenant?.contact_phone ?? null);
    if (!phone) return null;

    return { tenantId: active.tenantId, phone, bodyValues: [noticePlace(notice.city, notice.country), baghdadClock(notice.at)] };
}

/**
 * Sends a planned notice, within its number's and its shop's hourly limit.
 * Over a limit it sends nothing and says so in the log only (a scripted loop
 * is expected to hit it). A limiter that cannot answer sends nothing and is
 * reported, as is a message WhatsApp did not take.
 */
export async function deliverComputerSignInNotice(planned: PlannedNotice): Promise<void> {
    const limits = [
        ["number", `computer-sign-in-notice:phone:${planned.phone}`],
        ["shop", `computer-sign-in-notice:tenant:${planned.tenantId}`],
    ] as const;
    for (const [which, key] of limits) {
        const limit = await consumeRateLimit(key, NOTICE_LIMIT, NOTICE_WINDOW_SECONDS);
        if (limit.error) {
            reportOrderError(new Error(`Computer sign-in notice not sent: rate limiter unavailable (${limit.error})`), { operation: OPERATION, tenantId: planned.tenantId });
            return;
        }
        if (!limit.allowed) {
            console.info(`[${OPERATION}] not sent: the ${which} had ${NOTICE_LIMIT} notices in the last hour (shop ${planned.tenantId})`);
            return;
        }
    }

    const sent = await sendPlatformTemplate({
        phone: planned.phone,
        template: PLATFORM_WHATSAPP_TEMPLATES.computerSignInNotice,
        bodyValues: [...planned.bodyValues],
        label: OPERATION,
    });
    if (!sent.success) {
        reportOrderError(new Error(`Computer sign-in notice not sent: ${sent.error ?? "unknown"}`), { operation: OPERATION, tenantId: planned.tenantId });
    }
}
