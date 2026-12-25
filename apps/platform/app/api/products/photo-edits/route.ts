import { after, NextResponse, type NextRequest } from "next/server";
import { callerHasPermission } from "@/lib/auth/caller-has-permission";
import { requireMeteredCaller } from "@/lib/auth/require-metered-caller";
import { requireRequestCaller } from "@/lib/auth/require-request-caller";
import { env } from "@/lib/env";
import { notConfigured, withFailureReport } from "@/lib/job-monitor";
import { isAdminRole, PERMISSIONS } from "@/lib/permissions";
import { isOurPhoto } from "@/lib/product-photos/ai/files";
import { makePhoto } from "@/lib/product-photos/ai/make-photo";
import { photoAi } from "@/lib/product-photos/ai/provider";
import { photoAllowance, photoRefusal, startTry } from "@/lib/product-photos/ai/records";
import { startPhotoEditBody, type PhotoEditOffer } from "@/lib/product-photos/edits";
import { allowlistIncludes, parseTenantAllowlist } from "@/lib/tenant-allowlist";

export const dynamic = "force-dynamic";
/** The photo is made after the answer, in this same run: about a minute, and under five even when every step is slow. */
export const maxDuration = 300;

const BUCKET = "product-photo-edits";

const isOn = (tenantId: string) => allowlistIncludes(parseTenantAllowlist(env.AI_PHOTO_TENANT_IDS), tenantId);
const noAi = () => notConfigured(
    "[product-photos] AI photos are on (AI_PHOTO_TENANT_IDS), but this server has nothing to open the AI with: GEMINI_API_KEY, or a Vercel token for AI_PHOTO_PROVIDER=muse",
    { error: "AI photos are not set up on this server" },
);

/** GET /api/products/photo-edits: whether the shop has professional photos, and what it may still have made. */
async function handleGET(request: NextRequest): Promise<Response> {
    const caller = await requireRequestCaller(request, "member", { refuseWhileLocked: true });
    if (!caller.ok) return caller.response;
    if (!isOn(caller.tenantId)) {
        return NextResponse.json({ on: false, freeLeft: 0, planPhotos: 0, packLeft: 0, packs: [], feeIqd: 0, lookFeeIqd: 0, setFeeIqd: 0, triesEach: 0 } satisfies PhotoEditOffer);
    }
    const allowed = await callerHasPermission(request, caller, PERMISSIONS.EDIT_PRODUCTS, BUCKET);
    if (!allowed.ok) return allowed.response;
    if (!photoAi(request)) return noAi();

    const allowance = await photoAllowance(caller.tenantId);
    // As in packs/route.ts: thousands from the wallet at once are the owner's to spend.
    const packs = isAdminRole(caller.role) && !caller.readOnly ? allowance.packs : [];
    return NextResponse.json({ on: true, ...allowance, packs } satisfies PhotoEditOffer);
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

    if (!isOn(caller.tenantId)) return photoRefusal("off");
    const ai = photoAi(request);
    if (!ai) return noAi();
    // The server opens no address a shop typed in. Said before the try is opened, so it costs none.
    if (![edit.photoUrl, edit.sideUrl ?? edit.photoUrl].every(isOurPhoto)) return photoRefusal("gone");

    const opened = await startTry(caller, edit);
    if (!opened.ok) return photoRefusal(opened.why);
    if (!opened.run) return NextResponse.json({ status: opened.status }, { status: 202 });

    const { id, productId, background, look, words = null } = edit;
    after(() => makePhoto(ai, { id, productId, background, look, words, tenantId: caller.tenantId, sourceUrl: opened.source_url, sideUrl: opened.side_url ?? null }));
    return NextResponse.json({ status: "working" }, { status: 202 });
}

export const GET = withFailureReport("api/products/photo-edits GET", handleGET);
export const POST = withFailureReport("api/products/photo-edits POST", handlePOST);
