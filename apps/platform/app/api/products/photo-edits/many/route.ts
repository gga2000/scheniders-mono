import { after, NextResponse, type NextRequest } from "next/server";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { PERMISSIONS } from "@/lib/permissions";
import { isOurPhoto } from "@/lib/product-photos/ai/files";
import { makePhotos } from "@/lib/product-photos/ai/make-many";
import { drawnAs } from "@/lib/product-photos/ai/make-photo";
import { noAi, photosOn } from "@/lib/product-photos/ai/offered";
import { photoAi } from "@/lib/product-photos/ai/provider";
import { photoRefusal, readShopLook, startTries } from "@/lib/product-photos/ai/records";
import { startManyBody } from "@/lib/product-photos/edits";
import { isInPlace } from "@/lib/product-photos/looks";
import { endOf, SEASON_LOOK } from "@/lib/product-photos/seasons";

export const dynamic = "force-dynamic";
/** Every photo is made after the answer, in this same run (make-many.ts). */
export const maxDuration = 300;

/**
 * POST /api/products/photo-edits/many { photos: [{ id, productId, photoUrl }], background, look, season }:
 * has a new photo made of the main photo of many products, up to a whole shop.
 * Answers at once (202) with why some were not started. The same ids sent
 * again start nothing new. A season's photos carry the day they go by
 * themselves, which this server reads from the calendar.
 */
async function handlePOST(request: NextRequest): Promise<Response> {
    const caller = await requireMeteredCaller(request, {
        bucket: "product-photo-edits-many",
        limit: 20,
        windowSeconds: 3600,
        permission: PERMISSIONS.EDIT_PRODUCTS,
        refuseWhileLocked: true,
    });
    if (!caller.ok) return caller.response;

    const body = startManyBody.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const { photos, background, season } = body.data;

    if (!photosOn(caller.tenantId)) return photoRefusal("off");
    const ai = photoAi(request);
    if (!ai) return noAi();
    const seasonEnds = season ? endOf(season, Date.now()) : null;
    if (season && !seasonEnds) return photoRefusal("season");
    const look = season ? SEASON_LOOK[season] : body.data.look;

    // The server opens no address a shop typed in.
    const ours = photos.filter(({ photoUrl }) => isOurPhoto(photoUrl));
    const [opened, chosen] = await Promise.all([
        startTries(caller, { photos: ours, background, look, seasonEnds }),
        isInPlace(look) ? readShopLook(caller.tenantId) : null,
    ]);
    const products = new Map(ours.map(({ id, productId }) => [id, productId]));
    const drawn = drawnAs(look, null, caller.tenantId, chosen);
    const jobs = opened.flatMap((one) => {
        const productId = products.get(one.id);
        return one.ok && one.run && productId
            ? [{ id: one.id, productId, background, fix: null, ...drawn, tenantId: caller.tenantId, sourceUrl: one.source_url, sideUrl: null }]
            : [];
    });
    if (jobs.length > 0) after(() => makePhotos(ai, jobs));

    const refused = [...photos.slice(ours.length).map(() => "gone" as const), ...opened.flatMap((one) => (one.ok ? [] : [one.why]))];
    return NextResponse.json({ refused }, { status: 202 });
}

export const POST = withFailureReport("api/products/photo-edits/many POST", handlePOST);
