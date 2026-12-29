// The picture a chat shows under a price list's link.
// See lib/price-list-cover.ts.
import type { NextResponse } from "next/server";
import { readPriceList } from "@/lib/price-list";
import { priceListCover, priceListCoverVersion } from "@/lib/price-list-cover";
import { drawPriceListCover } from "@/lib/price-list-cover-render";
import { requireStoreTenant } from "@/lib/route-guards";
import { jpegResponse, sharePictureNotFound } from "@/lib/share-picture-render";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tenant: string; code: string; version: string }> },
): Promise<NextResponse> {
  const { tenant: tenantParam, code, version } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const list = await readPriceList(tenant.id, code, "ar");
  if (!list) return sharePictureNotFound();
  const cover = priceListCover(tenant, list);
  if (priceListCoverVersion(cover) !== version) return sharePictureNotFound();
  const { jpeg, whole } = await drawPriceListCover(cover);
  // Short a photo that could not be read: not kept, so the next ask tries again.
  return jpegResponse(jpeg, { draftView: tenant.is_draft_view === true || !whole });
}
