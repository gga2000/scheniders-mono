import { NextResponse, type NextRequest } from "next/server";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { shownCopy } from "@/lib/look-switch/change";
import { lookChoiceSchema, type TriedLookReply } from "@/lib/look-switch/contract";
import { ourPhotosIn } from "@/lib/look-switch/our-photos";
import { orderingOf } from "@/lib/look-switch/ordering";
import { readFacts, readShop, saveTriedLook, triedShopUrl } from "@/lib/look-switch/shop";
import { switchLook } from "@/lib/look-switch/switch-look";
import { getManifestEntry } from "@/lib/sections-manifest";
import { createTypedSupabaseServiceClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/**
 * POST /api/store-looks/try { look, keep_colors?, keep_product_page?, parts? }:
 * the merchant's own shop in a look, to walk around in before it is theirs.
 * Nothing of the shop changes: the dressed copy stands in store_looks, at an
 * address only the holder of the answered link can open
 * (apps/storefront/lib/tenant.ts triedShop). Open on every plan, as looking
 * is; the plan is asked when a look is chosen.
 */
async function handlePOST(request: NextRequest): Promise<NextResponse> {
    const caller = await requireRequestCaller(request, "tenant-admin", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const body = lookChoiceSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ success: false, error: "bad_request" }, { status: 400 });

    const db = createTypedSupabaseServiceClient();
    const shop = await readShop(db, caller.tenantId);
    const copy = shop && shownCopy(shop);
    if (!shop || !copy) return NextResponse.json({ success: false, error: "no_shop" }, { status: 404 });
    const switched = switchLook(copy, body.data.look, await readFacts(db, caller.tenantId, shop), {
        keepColors: body.data.keep_colors,
        keepProductPage: body.data.keep_product_page,
        parts: body.data.parts,
    });
    if (!switched) return NextResponse.json({ success: false, error: "no_look" }, { status: 404 });
    await saveTriedLook(db, caller.tenantId, body.data.look, switched.config);

    const data: TriedLookReply = {
        url: triedShopUrl(shop, caller.tenantId, request.nextUrl.host),
        own: switched.own,
        leftovers: switched.leftovers.map(({ type, ...part }) => ({ ...part, name_i18n: getManifestEntry(type)?.name ?? {} })),
        our_photos: ourPhotosIn(switched.config).length,
        ordering: orderingOf(switched.config),
    };
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
}

export const POST = withFailureReport("api/store-looks/try POST", handlePOST);
