import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { undoSamePerson, writeFailure } from "@/lib/all-stores-server";
import { notAnId } from "@/lib/route-id";

export const dynamic = "force-dynamic";

/**
 * DELETE: undo a "Same person" join. The join row stays, marked undone, for
 * the record; the database checks the super admin and writes the staff log.
 */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminPermission(request, "view_all_stores");
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  try {
    return NextResponse.json(await undoSamePerson(createAdminClient(), auth.user, id));
  } catch (error) {
    const known = writeFailure(error);
    if (known) return known;
    console.error("Undo same person API error:", error);
    return NextResponse.json({ error: "Failed to undo the join" }, { status: 500 });
  }
}
