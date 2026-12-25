// A product's main picture, made light enough for a link preview.
// See lib/share-picture.ts.
import type { NextResponse } from "next/server";
import { requireStoreTenant } from "@/lib/route-guards";
import { getProductBySlug } from "@/lib/queries";
import { sharePictureVersion } from "@/lib/share-picture";
import { sharePictureNotFound, sharePictureResponse } from "@/lib/share-picture-render";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tenant: string; id: string; version: string }> },
): Promise<NextResponse> {
  const { tenant: tenantParam, id, version } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const product = await getProductBySlug(tenant.id, id);
  const source = product?.image_url?.trim();
  if (!source || sharePictureVersion(source) !== version) return sharePictureNotFound();
  return sharePictureResponse(source, { draftView: tenant.is_draft_view === true });
}
