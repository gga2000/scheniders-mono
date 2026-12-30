import { after, NextResponse, type NextRequest } from "next/server";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { withFailureReport } from "@/lib/job-monitor";
import { isAdminRole, PERMISSIONS } from "@/lib/permissions";
import { isOurPhoto } from "@/lib/product-photos/ai/files";
import { drawnAs, makePhoto } from "@/lib/product-photos/ai/make-photo";
import { readOfferPhotos, startOfferTry } from "@/lib/product-photos/ai/offer-records";
import { noAi, photosOn } from "@/lib/product-photos/ai/offered";
import { photoAi } from "@/lib/product-photos/ai/provider";
import { photoRefusal, readShopLook } from "@/lib/product-photos/ai/records";
import { startOfferPhotoBody, type OfferPhotos } from "@/lib/product-photos/offers";
import { FIRST_SHOP_LOOK } from "@/lib/product-photos/shop-look";

export const dynamic = "force-dynamic";
/** The picture is made after the answer, in this same run, as in ../route.ts. */
export const maxDuration = 300;

const BUCKET = "product-photo-offers";

/** GET /api/products/photo-edits/offers: the store's offers of two or three products, and the pictures being made for one or waiting for a choice. */
async function handleGET(request: NextRequest): Promise<Response> {
    const caller = await requireRequestCaller(request, "member", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    const allowed = await callerHasPermission(request, caller, PERMISSIONS.EDIT_PRODUCTS, BUCKET);
    if (!allowed.ok) return allowed.response;
    // An offer is part of the live store, which its admins change.
    if (!photosOn(caller.tenantId) || !isAdminRole(caller.role) || caller.readOnly) {
        return NextResponse.json({ open: false, mayCreate: false, offers: [], pictures: [] } satisfies OfferPhotos);
    }
    return NextResponse.json({ open: true, ...(await readOfferPhotos(caller.tenantId)) } satisfies OfferPhotos);
}

/**
 * POST /api/products/photo-edits/offers { id, setId, products: [{ productId, photoUrl }], place, fix }:
 * has one photo made of two or three products together. Answers at once (202),
 * and the same id sent again starts nothing new, as for one product.
 */
async function handlePOST(request: NextRequest): Promise<Response> {
    const caller = await requireMeteredCaller(request, { bucket: BUCKET, limit: 60, windowSeconds: 3600, permission: PERMISSIONS.EDIT_PRODUCTS, refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    if (!isAdminRole(caller.role)) return NextResponse.json({ error: "Offers are for the shop's admins" }, { status: 403 });

    const body = startOfferPhotoBody.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    const edit = body.data;

    if (!photosOn(caller.tenantId)) return photoRefusal("off");
    const ai = photoAi(request);
    if (!ai) return noAi();
    // The server opens no address a shop typed in.
    if (!edit.products.every(({ photoUrl }) => isOurPhoto(photoUrl))) return photoRefusal("gone");

    const chosen = await readShopLook(caller.tenantId);
    const { background } = chosen ?? FIRST_SHOP_LOOK;
    const opened = await startOfferTry(caller, edit, background);
    if (!opened.ok) return photoRefusal(opened.why);
    if (!("photos" in opened)) return NextResponse.json({ status: "status" in opened ? opened.status : "working" }, { status: 202 });

    const [sourceUrl, ...others] = opened.photos;
    after(() =>
        makePhoto(ai, {
            id: edit.id,
            productId: opened.product,
            tenantId: caller.tenantId,
            sourceUrl,
            sideUrl: null,
            others,
            background,
            fix: edit.fix ?? null,
            ...drawnAs(edit.place ?? "auto", null, caller.tenantId, chosen),
        }),
    );
    return NextResponse.json({ status: "working" }, { status: 202 });
}

export const GET = withFailureReport("api/products/photo-edits/offers GET", handleGET);
export const POST = withFailureReport("api/products/photo-edits/offers POST", handlePOST);
