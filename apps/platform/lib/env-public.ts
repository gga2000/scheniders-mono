import { z } from "zod";
import { STORE_ROOT_DOMAIN } from "@scheniders/shared/store-address";

/**
 * The public half of the environment: the NEXT_PUBLIC_* values, which are
 * inlined into the browser bundle anyway. Browser code imports THIS module,
 * never lib/env, so the names of the server settings (keys, secrets, tenant
 * allow-lists) stay out of the browser's chunks (security review round 4,
 * SK-R4-01). lib/env re-exports these values with the server ones.
 */

const clientSchema = z.object({
    NEXT_PUBLIC_SUPABASE_URL: z
        .string()
        .url("NEXT_PUBLIC_SUPABASE_URL must be a valid URL"),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: z
        .string()
        .min(1, "NEXT_PUBLIC_SUPABASE_ANON_KEY is required"),
    NEXT_PUBLIC_SITE_URL: z
        .string()
        .url("NEXT_PUBLIC_SITE_URL must be a valid URL")
        .optional(),
    // Stores live at <slug>.<this> (Fermi A4: usefermi.com).
    NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN: z
        .string()
        .min(1)
        .default(STORE_ROOT_DOMAIN),
    // Cloudflare Turnstile site key (public). Unset = no CAPTCHA box; only
    // safe while Supabase Auth CAPTCHA protection is off.
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: z.string().min(1).optional(),
});

function validatePublicEnv() {
    const result = clientSchema.safeParse({
        NEXT_PUBLIC_SUPABASE_URL: (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim(),
        NEXT_PUBLIC_SUPABASE_ANON_KEY: (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim(),
        NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL?.trim() || undefined,
        NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN: process.env.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN?.trim() || undefined,
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || undefined,
    });

    if (!result.success) {
        const formatted = result.error.flatten().fieldErrors;
        const messages = Object.entries(formatted)
            .map(([key, errors]) => `  ${key}: ${errors?.join(", ")}`)
            .join("\n");
        throw new Error(
            `❌ Invalid environment variables:\n${messages}\n\nPlease check your .env.local file.`
        );
    }
    return result.data;
}

export const publicEnv = validatePublicEnv();
