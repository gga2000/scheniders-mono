import { after, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import type { AdmittedSignup } from "@/lib/signup-gate";
import { sendSignupWelcome } from "@/lib/signup-phone-code";
import type { CreatedShop } from "@/lib/signup-shop";
import { buildStorefrontUrl } from "@/lib/storefront-url";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";

/**
 * The welcome on WhatsApp (B11), to a proven number only. It goes after the
 * response: the merchant is not kept waiting on WhatsApp, and a failed send is
 * reported, never a reason to fail the signup.
 */
export function sendWelcomeLater(
    request: NextRequest,
    db: ReturnType<typeof createSupabaseServiceClient>,
    { details, welcomeVideo }: AdmittedSignup,
    shop: CreatedShop,
): void {
    if (!details.verified || !welcomeVideo) return;
    const welcome = {
        proof: details.verified.proof,
        tenantId: shop.id,
        phone: details.verified.phone,
        businessName: details.name,
        storeUrl: buildStorefrontUrl({
            slug: shop.slug,
            customDomain: null,
            rootDomain: env.NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN,
            hostname: request.nextUrl.host,
        }),
        videoUrl: welcomeVideo,
    };
    after(() => sendSignupWelcome(db, welcome));
}
