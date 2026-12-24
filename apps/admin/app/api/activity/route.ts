import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireAdminFromRequest } from "@/lib/api-auth";
import { activityKindFilter, isActivityKind } from "@/lib/activity-kinds";
import { readDayRange } from "@/lib/baghdad-day";
import { NOT_OWN_STEPS_LIST, detailsFor } from "@/lib/staff-actions";
import { logActor } from "@/lib/shop-timeline";
import { readStaffProfiles, staffNames } from "@/lib/staff-names";
import { z } from "zod";

/** PostgREST's answer to a page that starts past the last row ("Requested range not satisfiable"). */
const PAST_THE_END = "PGRST103";

/** A page or page size from the address; anything that is not a whole number reads as `usual`. */
function wholeNumber(value: string | null, usual: number): number {
  const n = Number(value ?? usual);
  return Number.isInteger(n) ? n : usual;
}

/** The staff ids a step's details name, beside the person who took it: a lead's old and new owner. */
function ownersMoved(log: { action: string; details: unknown }): { from?: unknown; to?: unknown } {
  return log.action === "reassign_lead" && typeof log.details === "object" && log.details !== null ? log.details : {};
}

/**
 * The owners' names for a moved lead ("Noor to Karrar"). No owner is null; an
 * owner whose profile is gone gets no name rather than a wrong one.
 */
function ownerNames(moved: { from?: unknown; to?: unknown }, names: ReadonlyMap<string, string>): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const side of ["from", "to"] as const) {
    if (!(side in moved)) continue;
    const id = moved[side];
    if (id === null) out[`${side}_name`] = null;
    else if (typeof id === "string" && names.has(id)) out[`${side}_name`] = names.get(id) ?? null;
  }
  return out;
}

/**
 * GET /api/activity: the staff log, newest first, a page at a time.
 *   kind               a kind of step (lib/activity-kinds)
 *   staff_id           one person's own steps, as their Team page counts them
 *   tenant_id          one shop's steps; the answer then names the shop
 *   date_from, date_to Baghdad days, both included
 * Every filter runs in the database, so the total and the pages are of the
 * filtered log. Any admin may read the log; what a login may not read of a
 * step (detailsFor) is taken out whatever the filter.
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminFromRequest(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const { searchParams } = request.nextUrl;

    // A kind of step (lib/activity-kinds), not a raw action name: the names
    // the old filter offered were never written.
    const kind = searchParams.get("kind");
    if (kind !== null && !isActivityKind(kind)) {
      return NextResponse.json({ error: `"${kind}" is not a kind of step` }, { status: 400 });
    }
    const tenantId = searchParams.get("tenant_id");
    if (tenantId !== null && !z.uuid().safeParse(tenantId).success) {
      return NextResponse.json({ error: "tenant_id must be a shop id" }, { status: 400 });
    }
    const staffId = searchParams.get("staff_id");
    if (staffId !== null && !z.uuid().safeParse(staffId).success) {
      return NextResponse.json({ error: "staff_id must be a staff member's id" }, { status: 400 });
    }
    const days = readDayRange(searchParams);
    if ("error" in days) return NextResponse.json({ error: days.error }, { status: 400 });

    const page = Math.max(1, wholeNumber(searchParams.get("page"), 1));
    const limit = Math.min(100, Math.max(1, wholeNumber(searchParams.get("limit"), 50)));
    // The bell asks every minute on every page and shows no total: counting the
    // whole log each time is work nobody reads. The Activity page pages by it.
    const counted = searchParams.get("count") !== "none";

    const supabase = createAdminClient();

    const readPage = async (wanted: number) => {
      let query = supabase
        .from("admin_activity_logs")
        .select(
          "id, action, details, tenant_id, admin_user_id, admin_label, actor_email, created_at, tenant:tenants(business_name)",
          counted ? { count: "exact" } : undefined,
        )
        .order("created_at", { ascending: false })
        // Steps written in the same instant need a fixed order, or a page boundary can skip or repeat one.
        .order("id", { ascending: false });

      if (kind) query = query.or(activityKindFilter(kind));
      if (tenantId) query = query.eq("tenant_id", tenantId);
      if (staffId) query = query.eq("admin_user_id", staffId).filter("action", "not.in", NOT_OWN_STEPS_LIST);
      if (days.gte) query = query.gte("created_at", days.gte);
      if (days.lt) query = query.lt("created_at", days.lt);

      return query.range((wanted - 1) * limit, wanted * limit - 1);
    };

    const [asked, shopRead] = await Promise.all([
      readPage(page),
      // Its name, for a link that carries only its id. A shop with no steps still has one.
      tenantId ? supabase.from("tenants").select("id, business_name, display_id").eq("id", tenantId).maybeSingle() : null,
    ]);
    if (shopRead?.error) throw shopRead.error;

    // A link to a page the filtered log does not reach opens its first page.
    const pastTheEnd = asked.error?.code === PAST_THE_END;
    const { data, error, count } = pastTheEnd ? await readPage(1) : asked;
    if (error) throw error;

    // Each step named as the Merchants badge and the shop's timeline name the
    // same row, so one step names one person on every page (round 25 data new 2).
    const rows = data ?? [];
    const people = rows.flatMap((row) => {
      const moved = ownersMoved(row);
      return [row.admin_user_id, moved.from, moved.to].filter((id): id is string => typeof id === "string");
    });
    const names = staffNames(await readStaffProfiles(supabase, people));

    return NextResponse.json({
      logs: rows.map(({ tenant, ...log }) => {
        const shop = Array.isArray(tenant) ? tenant[0] : tenant;
        const details = detailsFor({ id: auth.user.id, role: auth.role }, log);
        const owners = ownerNames(ownersMoved(log), names);
        return {
          ...log,
          details: Object.keys(owners).length > 0 ? { ...details, ...owners } : details,
          actor: logActor(log, names),
          business_name: shop?.business_name ?? null,
        };
      }),
      ...(shopRead ? { shop: shopRead.data } : {}),
      total: counted ? (count ?? 0) : null,
      page: pastTheEnd ? 1 : page,
      limit,
    });
  } catch (error) {
    console.error("Activity API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch activity logs" },
      { status: 500 }
    );
  }
}
