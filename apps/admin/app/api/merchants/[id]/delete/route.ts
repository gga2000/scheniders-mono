import { NextRequest, NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { deleteShop, readShopDeletePreview } from "@/lib/shop-delete";
import { removeDeletedShopFiles } from "@/lib/shop-delete-files";
import { staffReasonSchema } from "@/lib/staff-reason";
import { notAnId } from "@/lib/route-id";

/** Files removed in the delete's own request; the hourly job removes the rest. */
const FILES_NOW = 1000;

const bodySchema = z.object({
  /** The shop number staff typed: the database checks it against the shop's own. */
  confirm_number: z.number().int().positive(),
  reason: staffReasonSchema,
  /** The extra tick for a shop that moved real money. */
  force: z.boolean(),
});

/**
 * GET: what deleting the shop takes with it, and the money it moved, for the
 * dialog. `delete_shops`, super admins only; the database checks again.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminPermission(request, "delete_shops");
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  try {
    const result = await readShopDeletePreview(createAdminClient(), id, auth.user);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json(result.preview);
  } catch (error) {
    console.error("Shop delete preview error:", error);
    return NextResponse.json({ error: "Failed to read what the delete takes" }, { status: 500 });
  }
}

/**
 * POST: delete the shop for good (Ali, 3 Dec 2026). admin_delete_shop does
 * it in one transaction, keeps a short record and writes the staff log line.
 * Then the shop's files go through the Storage API; any left are removed by
 * the hourly job.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminPermission(request, "delete_shops");
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  try {
    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid body" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const result = await deleteShop(
      supabase,
      id,
      parsed.data.confirm_number,
      parsed.data.reason,
      parsed.data.force,
      auth.user,
    );
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });

    // The shop is gone either way: a file that fails here waits for the hourly job.
    let files: { removed: number; left: number } | null = null;
    try {
      const done = await removeDeletedShopFiles(supabase, { tenantId: id, limit: FILES_NOW });
      files = { removed: done.removed, left: done.left + done.stuck };
    } catch (error) {
      console.error("Deleted shop files error:", error);
      Sentry.captureException(error, { tags: { step: "deleted-shop-files" }, extra: { tenant_id: id } });
    }

    return NextResponse.json({ ...result.deleted, files });
  } catch (error) {
    console.error("Shop delete error:", error);
    return NextResponse.json({ error: "Failed to delete the shop" }, { status: 500 });
  }
}
