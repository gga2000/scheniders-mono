import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminPermission } from "@/lib/api-auth";
import { giftDeskAnswerSchema, shopNumberFrom, type GiftDesk } from "@/lib/gift-desk";
import { readStaffProfiles, staffNames } from "@/lib/staff-names";
import { logActor } from "@/lib/shop-timeline";

type GiftRow = { created_by: string | null; actor_email: string | null };

/**
 * GET /api/money-desk/gifts?number=<shop number> — the money desk's Give tab
 * (g3, g4): the shop with that number (its state, plan price, wallet, trial
 * or month end, lock, and every gift it got, with the staff reason), and the
 * latest gifts across shops. Without a number, only the latest gifts. Read
 * by staff who check payments; giving days keeps its own permissions on the
 * shop page's routes.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminPermission(request, "check_payments");
  if (auth instanceof NextResponse) return auth;

  const typed = new URL(request.url).searchParams.get("number");
  const number = typed === null || typed.trim() === "" ? null : shopNumberFrom(typed);
  if (typed !== null && typed.trim() !== "" && number === null) {
    return NextResponse.json({ error: "A shop number is digits only, like 100095" }, { status: 400 });
  }

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("admin_gift_desk", number === null ? {} : { _display_id: number });
    if (error) throw error;
    const desk = giftDeskAnswerSchema.parse(data);

    const rows: GiftRow[] = [...(desk.shop?.gifts ?? []), ...desk.recent];
    const names = staffNames(await readStaffProfiles(supabase, rows.map((row) => row.created_by)));
    const by = ({ created_by, actor_email }: GiftRow) =>
      logActor({ admin_user_id: created_by, admin_label: null, actor_email }, names);

    const answer: GiftDesk = {
      searched: desk.searched,
      shop: desk.shop
        ? {
            ...desk.shop,
            gifts: desk.shop.gifts.map(({ created_by, actor_email, ...gift }) => ({
              ...gift,
              by: by({ created_by, actor_email }),
            })),
          }
        : null,
      recent: desk.recent.map(({ created_by, actor_email, ...gift }) => ({ ...gift, by: by({ created_by, actor_email }) })),
    };
    return NextResponse.json(answer);
  } catch (error) {
    console.error("Gift desk API error:", error);
    return NextResponse.json({ error: "Failed to load the gifts" }, { status: 500 });
  }
}
