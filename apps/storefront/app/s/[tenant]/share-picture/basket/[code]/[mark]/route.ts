// The picture a basket's link shows in the chat. See lib/basket-picture.ts.
import type { NextResponse } from "next/server";
import { basketMark } from "@scheniders/shared/basket-link";
import { basketLinkPicture, readBasketLink } from "@/lib/basket-link";
import { drawBasketPicture } from "@/lib/basket-picture-render";
import { requireStoreTenant } from "@/lib/route-guards";
import { jpegResponse, sharePictureNotFound } from "@/lib/share-picture-render";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tenant: string; code: string; mark: string }> },
): Promise<NextResponse> {
  const { tenant: tenantParam, code, mark } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const link = await readBasketLink(tenant.id, code);
  if (!link) return sharePictureNotFound();
  const { jpeg, whole } = await drawBasketPicture(await basketLinkPicture(tenant, link.checked));
  // Kept only under the mark of what it shows: an older address is answered
  // with today's basket, and a photo missing now is tried again next time.
  const kept = whole && mark === basketMark(link.checked) && tenant.is_draft_view !== true;
  return jpegResponse(jpeg, { draftView: !kept });
}
