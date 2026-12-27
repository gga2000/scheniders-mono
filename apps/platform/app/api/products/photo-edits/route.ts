import { after, NextResponse, type NextRequest } from "next/server";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { isAdminRole, PERMISSIONS } from "@/lib/permissions";
import { isOurPhoto } from "@/lib/product-photos/ai/files";
import { drawnAs, makePhoto } from "@/lib/product-photos/ai/make-photo";
import { noAi, photosOn } from "@/lib/product-photos/ai/offered";
import { photoAi } from "@/lib/product-photos/ai/provider";
import { photoAllowance, photoRefusal, readShopLook, startTry } from "@/lib/product-photos/ai/records";
import { startPhotoEditBody, type PhotoEditOffer } from "@/lib/product-photos/edits";
import { isInPlace } from "@/lib/product-photos/looks";
import { endOf } from "@/lib/product-photos/seasons";

export const dynamic = "force-dynamic";
/** The photo is made after the answer, in this same run: about a minute, and under five even when every step is slow. */
export const maxDuration = 300;

const BUCKET = "product-photo-edits";

/** GET /api/products/photo-edits: whether the shop has professional photos, and what it may still have made. */
async function handleGET(request: NextRequest): Promise<Response> {
    const caller = await requireRequestCaller(request, "member", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    if (!photosOn(caller.tenantId)) {
        return NextResponse.json({ on: false, freeLeft: 0, planPhotos: 0, packLeft: 0, packs: [], feeIqd: 0, lookFeeIqd: 0, setFeeIqd: 0, triesEach: 0, shopLook: null } satisfies PhotoEditOffer);
    }
    const allowed = await callerHasPermission(request, caller, PERMISSIONS.EDIT_PRODUCTS, BUCKET);
    if (!allowed.ok) return allowed.response;
    if (!photoAi(request)) return noAi();

    const [allowance, shopLook] = await Promise.all([photoAllowance(caller.tenantId), readShopLook(caller.tenantId)]);
    // As in packs/route.ts: thousands from the wallet at once are the owner's to spend.
    const packs = isAdminRole(caller.role) && !caller.readOnly ? allowance.packs : [];
    return NextResponse.json({ on: true, ...allowance, packs, shopLook } satisfies PhotoEditOffer);
}

/**
 * POST /api/products/photo-edits { id, productId, photoUrl, background, look… }:
 * has a new photo made of one that is on a product. Answers at once with where
 * that stands (202); the phone reads the result from product_photo_edits. The
 * same id sent again starts nothing new.
 */
async function handlePOST(request: NextRequest): Promise<Response> {
    const caller = await requireMeteredCaller(request, {
        bucket: BUCKET,
        // The database holds a shop to 60 runs a day; this leaves room to send each of them twice.
        limit: 120,
        windowSeconds: 3600,
        permission: PERMISSIONS.EDIT_PRODUCTS,
        refuseWhileLocked: true,
    });
    if (!caller.ok) return caller.response;

    const body = startPhotoEditBody.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const edit = body.data;

    if (!photosOn(caller.tenantId)) return photoRefusal("off");
    const ai = photoAi(request);
    if (!ai) return noAi();
    // The server opens no address a shop typed in. Said before the try is opened, so it costs none.
    if (![edit.photoUrl, edit.sideUrl ?? edit.photoUrl].every(isOurPhoto)) return photoRefusal("gone");

    const seasonEnds = edit.season ? endOf(edit.season, Date.now()) : null;
    if (edit.season && !seasonEnds) return photoRefusal("season");

    const opened = await startTry(caller, edit, seasonEnds);
    if (!opened.ok) return photoRefusal(opened.why);
    if (!opened.run) return NextResponse.json({ status: opened.status }, { status: 202 });

    const { id, productId, background, look, words = null, fix = null } = edit;
    const drawn = drawnAs(look, words, caller.tenantId, isInPlace(look) ? await readShopLook(caller.tenantId) : null);
    after(() => makePhoto(ai, { id, productId, background, fix, ...drawn, tenantId: caller.tenantId, sourceUrl: opened.source_url, sideUrl: opened.side_url ?? null }));
    return NextResponse.json({ status: "working" }, { status: 202 });
}

export const GET = withFailureReport("api/products/photo-edits GET", handleGET);
export const POST = withFailureReport("api/products/photo-edits POST", handlePOST);
