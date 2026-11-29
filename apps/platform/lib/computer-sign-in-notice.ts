// =====================================================================
// The WhatsApp notice after a computer signs in by QR (security audit A-02)
// =====================================================================
// «دخل واحد لمتجرك من حاسبة، بغداد، 4:21 العصر. مو انت؟ افتح التطبيق واطلع
// من كل الأجهزة.» goes to the shop owner's number (tenants.contact_phone,
// the mobile typed at signup) from Fermi's own WhatsApp number, once the
// computer has its session. It runs after the answer (`after`), so nothing
// about it can hold up or undo the sign-in; anything that stops it is
// reported. Template: PLATFORM_WHATSAPP_TEMPLATES.computerSignInNotice.
// =====================================================================

import { normalizeIraqiMobile } from "@scheniders/shared";
import { PLATFORM_WHATSAPP_TEMPLATES } from "@scheniders/shared/whatsapp-templates";
import { resolveActiveTenant } from "@/lib/auth/resolve-active-tenant";
import { describePlace } from "@/lib/computer-sign-in";
import { sendPlatformTemplate } from "@/lib/interakt";
import { reportOrderError } from "@/lib/order-telemetry";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

const OPERATION = "computer-sign-in-notice";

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

/**
 * Sends the notice to the owner of the shop the computer opens. Platform staff
 * act in other people's shops, so a staff sign-in tells no shop owner. Throws
 * only when the shop cannot be read; the caller reports that.
 */
export async function sendComputerSignInNotice(admin: ServiceClient, notice: ComputerSignInNotice): Promise<void> {
    const active = await resolveActiveTenant(notice.userId);
    if (!active.ok) {
        reportOrderError(new Error(`Computer sign-in notice: no shop for the account (${active.error})`), { operation: OPERATION });
        return;
    }
    if (active.platformAdmin) return;

    const { data: tenant, error } = await admin.from("tenants").select("contact_phone").eq("id", active.tenantId).maybeSingle();
    if (error) throw new Error(`Computer sign-in notice: shop not read (${error.message})`);
    const phone = normalizeIraqiMobile(tenant?.contact_phone ?? null);
    if (!phone) {
        reportOrderError(new Error("Computer sign-in notice: the shop has no owner mobile"), { operation: OPERATION, tenantId: active.tenantId });
        return;
    }

    const sent = await sendPlatformTemplate({
        phone,
        template: PLATFORM_WHATSAPP_TEMPLATES.computerSignInNotice,
        bodyValues: [noticePlace(notice.city, notice.country), baghdadClock(notice.at)],
        label: OPERATION,
    });
    if (!sent.success) {
        reportOrderError(new Error(`Computer sign-in notice not sent: ${sent.error ?? "unknown"}`), { operation: OPERATION, tenantId: active.tenantId });
    }
}
