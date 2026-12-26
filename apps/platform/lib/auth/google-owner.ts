import { isSupportViewer } from "@/lib/auth/own-page-write";
import { googleEmailOf } from "@/lib/auth/own-google";
import type { ShopOwner } from "@/lib/signup-shop";
import { createSupabaseServerClient } from "@/lib/supabase-server";

/**
 * The Google account this browser is signed in with, as the owner of a shop to
 * be made: shown by the sign-up page, and asked again by the route that makes
 * the shop (/api/auth/signup/google). Null for nobody, and for any other account.
 */
export async function readGoogleOwner(): Promise<ShopOwner | null> {
    const browser = await createSupabaseServerClient();
    const { data } = await browser.auth.getUser();
    if (!data.user || isSupportViewer(data.user)) return null;
    const email = googleEmailOf(data.user);
    return email === null ? null : { userId: data.user.id, email };
}
