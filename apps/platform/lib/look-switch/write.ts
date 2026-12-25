import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@scheniders/supabase";
import { bearerTokenOf } from "@/lib/auth/step-up";
import { planLockedBody } from "@/lib/plan-gate";
import { planLockedFeature } from "@/lib/plan-lock";
import { getStoreTemplate } from "@/lib/store-templates";
import { createSupabaseServerClientWithToken } from "@/lib/supabase-server";
import { lookOf } from "@/lib/store-dress";
import { afterChange, lookStatus, type LookChange, type ShopLooks } from "./change";
import type { LookChangeReply, StoreLooksError } from "./contract";
import { freshShopUrl, readShop, saveLookChange, type Shop } from "./shop";

/** How often a change is made again from newer copies: an open editor saves
 *  the draft every few seconds. */
const MAX_TRIES = 3;

const refuse = (error: StoreLooksError, status: number) => NextResponse.json({ success: false, error }, { status });

/** The name the look a shop leaves has in its version history. */
function oldLabelOf(shop: ShopLooks): string {
    const look = lookOf(shop.live);
    const name = look ? getStoreTemplate(look)?.name_i18n.ar : undefined;
    return name ? `شكل ${name} قبل التغيير` : "شكل المتجر قبل التغيير";
}

/**
 * Makes a change of look and writes it, as the merchant. When the shop moved
 * between the read and the write (another tab, the editor's own save), the
 * change is made again from what it is now, so nothing newer is written over.
 */
export async function writeLookChange(
    request: NextRequest,
    db: SupabaseClient<Database>,
    tenantId: string,
    first: Shop,
    plan: (shop: Shop) => LookChange | null,
): Promise<NextResponse> {
    const token = bearerTokenOf(request);
    if (!token) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    const asMerchant = createSupabaseServerClientWithToken(token);

    let shop: Shop | null = first;
    for (let tries = 1; shop; tries++) {
        const change = plan(shop);
        if (!change) return refuse("nothing_to_change", 409);
        const refused = await saveLookChange(asMerchant, tenantId, shop, change, oldLabelOf(shop));
        if (!refused) {
            const data: LookChangeReply = {
                status: lookStatus(afterChange(shop, change)),
                store_url: change.live && freshShopUrl(shop, tenantId, request.nextUrl.host),
            };
            return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
        }
        // The draft starts a paid setting the live store does not run yet.
        const lockedTool = planLockedFeature(refused);
        if (lockedTool) return NextResponse.json({ success: false, ...planLockedBody(lockedTool) }, { status: 403 });
        if (refused.code === "42501") return NextResponse.json({ success: false, error: "forbidden" }, { status: 403 });
        if (refused.code !== "PT409") throw new Error(`Store looks: the change was not written: ${refused.message}`);
        if (tries === MAX_TRIES) return refuse("draft_changed", 409);
        shop = await readShop(db, tenantId);
    }
    return refuse("no_shop", 404);
}
