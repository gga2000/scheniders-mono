import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { normalizeIraqiMobile, SHOP_NAME_MAX } from "@scheniders/shared";
import { FIRST_TOUCH_COOKIE, readFirstTouchCookie, signupDoor } from "@scheniders/shared/signup-door";
import { BUSINESS_TYPE_IDS } from "@/lib/business-types";
import { reportOrderError } from "@/lib/order-telemetry";
import { consumeRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { requestIp } from "@/lib/request-ip";
import { slugTaken } from "@/lib/signup-answers";
import { loadSignupWhatsApp, releaseSignupProof, spendSignupProof } from "@/lib/signup-phone-code";
import type { ShopDetails, VerifiedPhone } from "@/lib/signup-shop";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { ensureUniqueSlug, generateSlug, isSlugFree, suggestFreeSlug } from "@/lib/tenant";
import { normalizeSlug, slugRejection } from "@/lib/tenant-slug";
import { verifyTurnstile } from "@/lib/turnstile";

/**
 * What every sign-up passes before anything is made, with an email and a
 * password (/api/auth/signup) or with Google (/api/auth/signup/google): the
 * hourly limits, the CAPTCHA, a store address that can be used, and the
 * owner's WhatsApp code while the console asks for one.
 */

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

// Each signup creates an auth user, a tenant and four supporting rows with the
// service role. Vercel sets the client IP; mobile carriers share NATs, so the
// cap is generous for people and still stops scripted tenant creation.
const SIGNUP_LIMIT = 10;
const SIGNUP_WINDOW_SECONDS = 60 * 60;
/** Requests of any kind from one address. Iraqi carriers put many people behind one, so only real tries spend SIGNUP_LIMIT. */
const REQUEST_LIMIT = 100;

const optionalText = z.string().trim().max(200).optional().transform((v) => v || null);

/** What a sign-up says about its shop. */
export const shopFields = {
    // The identity save in Settings and the guide takes the same length.
    business_name: z.string().trim().min(1).max(SHOP_NAME_MAX),
    /**
     * The owner's mobile, the store's WhatsApp. Optional; one that is there
     * must be an Iraqi mobile, and it is saved as 07XXXXXXXXX whether it was
     * typed with Arabic, Persian or English digits, spaces or +964.
     */
    contact_phone: z
        .string()
        .max(40)
        .optional()
        .transform((v, ctx) => {
            if (v === undefined || v.trim() === "") return null;
            const mobile = normalizeIraqiMobile(v);
            if (!mobile) {
                ctx.addIssue({ code: "custom", message: "Not an Iraqi mobile number" });
                return z.NEVER;
            }
            return mobile;
        }),
    city: optionalText,
    /**
     * «شنو تبيع؟» (Fermi B10), in the order ticked. The form asks for at least
     * one; a page loaded before the question existed sends none, and that
     * store starts neutral like every store made before it.
     */
    business_types: z
        .array(z.enum(BUSINESS_TYPE_IDS))
        .max(BUSINESS_TYPE_IDS.length)
        .optional()
        .transform((types) => [...new Set(types ?? [])]),
    /**
     * The store's address the merchant chose (Fermi B11). Taken exactly or
     * refused: a store never ends up on an address its owner did not pick.
     * A page loaded before the field existed sends none, and the address is
     * made from the store's name as before.
     */
    slug: z.string().max(64).optional().transform((v) => (v === undefined ? undefined : normalizeSlug(v))),
    captcha_token: z.string().optional(),
    /**
     * The proof /api/auth/phone-code/verify handed back for contact_phone
     * (Fermi B11). Needed while the console's code switch is on.
     */
    phone_proof: z.uuid().optional(),
    /**
     * The terms the line under the button linked to. A page loaded before the
     * line existed sends none, and that account is not marked as having agreed.
     */
    terms_version: z.string().max(20).optional(),
    /** This visit's saved number and answers (lib/signup-start.ts); none when the owner gave no number. */
    start_id: z.uuid().optional(),
};
const shopFieldsSchema = z.object(shopFields);
type ShopFields = z.infer<typeof shopFieldsSchema>;

/** The 429 answer when this key is over its hourly limit, else null. */
async function overSignupLimit(key: string, max: number): Promise<NextResponse | null> {
    const limit = await consumeRateLimit(key, max, SIGNUP_WINDOW_SECONDS);
    if (limit.error) {
        // Fails open so signup keeps working, but never silently.
        reportOrderError(new Error(`Rate limiter unavailable: ${limit.error}`), { operation: "signup-rate-limit" });
    }
    if (limit.allowed) return null;
    return NextResponse.json(
        { error: `Too many sign-up attempts. Try again in ${limit.retryAfterSeconds}s.` },
        { status: 429, headers: rateLimitHeaders(limit, max) },
    );
}

/** The 429 answer for an address that sends requests of any kind in a flood, else null. */
export function refuseSignupFlood(request: NextRequest): Promise<NextResponse | null> {
    return overSignupLimit(`signup-request:${requestIp(request)}`, REQUEST_LIMIT);
}

export interface AdmittedSignup {
    refused: null;
    details: ShopDetails;
    /** The welcome video for a proven number; null when none is sent. */
    welcomeVideo: string | null;
    /** The spent phone proof goes back when no shop comes of it. */
    giveBackProof: () => Promise<void>;
}

/** The checks, in order. Whatever `refused` holds is the answer, and nothing was made. */
export async function admitSignup(request: NextRequest, db: ServiceClient, fields: ShopFields): Promise<AdmittedSignup | { refused: NextResponse }> {
    // The account and the shop are written with the service role, so Supabase's
    // own CAPTCHA never sees them: check the Turnstile token here first.
    const ip = requestIp(request);
    const captcha = await verifyTurnstile(fields.captcha_token, ip === "unknown" ? null : ip);
    if (!captcha.ok) {
        if (captcha.reason === "unavailable") {
            reportOrderError(new Error("Turnstile siteverify unavailable"), { operation: "signup-captcha" });
            return {
                refused: NextResponse.json({ error: "Security check unavailable. Try again in a minute.", code: "captcha_unavailable" }, { status: 503 }),
            };
        }
        return { refused: NextResponse.json({ error: "Security check failed. Try again.", code: "captcha_failed" }, { status: 403 }) };
    }
    // Counted only now: an empty or robot request must not use up the
    // tries of everyone else behind the same address.
    const tooMany = await overSignupLimit(`signup:${ip}`, SIGNUP_LIMIT);
    if (tooMany) return { refused: tooMany };

    // The store's slug is chosen before any account exists: the lookups
    // throw when they fail, and failing here leaves nothing behind.
    const base = fields.slug ?? generateSlug(fields.business_name);
    if (fields.slug !== undefined) {
        const rejection = slugRejection(fields.slug);
        if (rejection) {
            return { refused: NextResponse.json({ error: "This store address cannot be used.", code: "slug_invalid", reason: rejection }, { status: 422 }) };
        }
        if (!(await isSlugFree(fields.slug))) return { refused: slugTaken(await suggestFreeSlug(fields.slug)) };
    }
    const first = fields.slug ?? (await ensureUniqueSlug(base));

    // The owner's mobile, proven by a WhatsApp code (B11). While the console's
    // switch is on, the store is made only for a number its owner proved; the
    // proof is spent here and given back if the shop is not made.
    const whatsApp = await loadSignupWhatsApp(db);
    let verified: VerifiedPhone | null = null;
    if (whatsApp.phone_code) {
        const phone = fields.contact_phone;
        if (!phone || !fields.phone_proof || !(await spendSignupProof(db, fields.phone_proof, phone))) {
            return { refused: NextResponse.json({ error: "Confirm your WhatsApp number first.", code: "phone_unverified" }, { status: 422 }) };
        }
        verified = { phone, proof: fields.phone_proof };
    }

    return {
        refused: null,
        details: {
            name: fields.business_name,
            businessTypes: fields.business_types,
            address: { first, base, chosen: fields.slug !== undefined },
            contactPhone: fields.contact_phone,
            verified,
            city: fields.city,
            // The first tagged link this visitor arrived on (set by the
            // middleware), or Meta's click cookie from the usefermi.com landing.
            door: signupDoor(readFirstTouchCookie(request.cookies.get(FIRST_TOUCH_COOKIE)?.value), request.cookies.has("_fbc")),
        },
        welcomeVideo: verified && whatsApp.welcome ? whatsApp.welcome_video_url : null,
        giveBackProof: async () => {
            if (verified) await releaseSignupProof(db, verified.proof);
        },
    };
}
