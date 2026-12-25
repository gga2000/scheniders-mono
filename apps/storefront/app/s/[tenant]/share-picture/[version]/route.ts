// The store's own share pictures (brand kit, SEO settings, each page's), made
// light enough for a link preview. See lib/share-picture.ts.
import type { NextResponse } from "next/server";
import { requireStoreTenant } from "@/lib/route-guards";
import { sharePictureVersion, storeConfigPictures } from "@/lib/share-picture";
import { sharePictureNotFound, sharePictureResponse } from "@/lib/share-picture-render";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tenant: string; version: string }> },
): Promise<NextResponse> {
  const { tenant: tenantParam, version } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const source = storeConfigPictures(tenant).find((url) => sharePictureVersion(url) === version);
  if (!source) return sharePictureNotFound();
  return sharePictureResponse(source, { draftView: tenant.is_draft_view === true });
}
