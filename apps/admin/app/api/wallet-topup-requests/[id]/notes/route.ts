import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { notAnId } from "@/lib/route-id";
import { SaveRequestIdSchema, staleTabWords } from "@/lib/saved-once";
import { PAGE_OUT_OF_DATE } from "@/lib/staff-reason";
import { staffNameOf } from "@/lib/staff-names";
import { TOPUP_NOTE_MAX, topupNoteBodySchema, topupNoteSchema } from "@/lib/topup-queue";

const NoteRequestSchema = topupNoteBodySchema.extend(SaveRequestIdSchema.shape);

const resultSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
  repeat: z.boolean().optional(),
  note: topupNoteSchema.optional(),
});

/**
 * POST /api/wallet-topup-requests/:id/notes — a team note on a transfer
 * receipt (money desk q3): { body, request_id }. The shop never sees it. The
 * press's request id makes it once: a press again after a lost answer gets
 * the first note back, marked duplicate, as a shop's notes do. The note row
 * is the record (it names its author), so no staff log row is written.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;
  const missing = notAnId(id);
  if (missing) return missing;

  const parsed = NoteRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: staleTabWords(parsed.error) ?? parsed.error.issues[0]?.message ?? "Write the note first" },
      { status: 400 },
    );
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("admin_topup_add_note", {
      _request_id: id,
      _admin_id: auth.user.id,
      _admin_name: await staffNameOf(supabase, auth),
      _body: parsed.data.body,
      _client_request_id: parsed.data.request_id,
    });
    if (error) throw error;
    const result = resultSchema.parse(data);

    if (result.success && result.note) {
      return result.repeat
        ? NextResponse.json({ note: result.note, duplicate: true })
        : NextResponse.json({ note: result.note }, { status: 201 });
    }
    if (result.error === "not_found") return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
    if (result.error === "bad_note") {
      return NextResponse.json({ error: `A note is 1 to ${TOPUP_NOTE_MAX} characters` }, { status: 400 });
    }
    // The id was used for another receipt or by someone else: a tab from before a change.
    if (result.error === "request_reused") return NextResponse.json({ error: PAGE_OUT_OF_DATE }, { status: 409 });
    return NextResponse.json({ error: result.error ?? "Could not save the note" }, { status: 422 });
  } catch (error) {
    console.error("Receipt note error:", error);
    return NextResponse.json({ error: "Failed to save the note" }, { status: 500 });
  }
}
