// The picture the link of a shared basket shows in the chat: what is in it, and a plus. See lib/basket-picture.ts.
import type { NextResponse } from "next/server";
import { storeBasketPicture } from "@/lib/basket-link";
import { drawBasketPicture } from "@/lib/basket-picture-render";
import { readGroupBasket, viewGroupBasket } from "@/lib/group-basket";
import { requireStoreTenant } from "@/lib/route-guards";
import { jpegResponse, sharePictureNotFound } from "@/lib/share-picture-render";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tenant: string; code: string; mark: string }> },
): Promise<NextResponse> {
  const { tenant: tenantParam, code, mark } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const basket = await readGroupBasket(tenant.id, code);
  if (!basket) return sharePictureNotFound();
  const { photos } = await viewGroupBasket(tenant, basket, null);
  const { jpeg, whole } = await drawBasketPicture(await storeBasketPicture(tenant, photos, "plus"));
  // Kept only under the version of the basket it shows, as basket/[code]/[mark].
  const kept = whole && mark === String(basket.version) && tenant.is_draft_view !== true;
  return jpegResponse(jpeg, { draftView: !kept });
}
