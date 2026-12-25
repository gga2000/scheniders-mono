// The share picture made for a store that uploaded none.
// See lib/made-share-picture.ts.
import type { NextResponse } from "next/server";
import { requireStoreTenant } from "@/lib/route-guards";
import { madePicture, madePictureVersion } from "@/lib/made-share-picture";
import { drawMadePicture } from "@/lib/made-share-picture-render";
import { jpegResponse, sharePictureNotFound } from "@/lib/share-picture-render";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ tenant: string; version: string }> },
): Promise<NextResponse> {
  const { tenant: tenantParam, version } = await params;
  const tenant = await requireStoreTenant(tenantParam);
  const made = await madePicture(tenant);
  if (madePictureVersion(made) !== version) return sharePictureNotFound();
  try {
    return jpegResponse(await drawMadePicture(made), { draftView: tenant.is_draft_view === true });
  } catch (error) {
    // The photo could not be read: the name alone, not cached, so the next ask tries again.
    console.error("[share-picture] drawing without the photo:", error);
    return jpegResponse(await drawMadePicture({ ...made, photo: null }), { draftView: true });
  }
}
