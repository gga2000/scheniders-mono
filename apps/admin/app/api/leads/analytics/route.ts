import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/admin-supabase";
import { requireBearerAdmin } from "@/lib/api-auth";
import { monthOf } from "@/lib/baghdad-day";
import { monthsEnding } from "@/lib/console-stats";
import { everyRow } from "@/lib/every-row";

export async function GET(request: NextRequest) {
  try {
    const admin = await requireBearerAdmin(request);
    if (admin instanceof NextResponse) return admin;

    const supabase = createAdminClient();

    // Every lead, a page at a time: one request stops at 1,000 rows and does
    // not say so. Drafts are unfinished and excluded so they never inflate
    // pipeline counts or revenue forecasts.
    const allLeads = await everyRow((from, to) =>
      supabase
        .from("leads")
        .select("id, status, platform, tier, industry_id, lead_score, estimated_monthly_revenue, assigned_to, created_by, created_at, converted_at, industry:industries(name, name_ar)")
        .eq("is_draft", false)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    );
    const total = allLeads.length;

    // By status
    const by_status: Record<string, number> = {};
    for (const l of allLeads) {
      by_status[l.status] = (by_status[l.status] || 0) + 1;
    }

    // By platform
    const by_platform: Record<string, number> = {};
    for (const l of allLeads) {
      by_platform[l.platform] = (by_platform[l.platform] || 0) + 1;
    }

    // By tier
    const by_tier: Record<string, number> = {};
    for (const l of allLeads) {
      by_tier[l.tier] = (by_tier[l.tier] || 0) + 1;
    }

    // By industry
    type IndustryName = { name: string; name_ar: string | null };
    const industryMap = new Map<string, { industry_name: string; industry_name_ar: string | null; count: number }>();
    for (const l of allLeads) {
      const joined = l.industry as unknown as IndustryName | IndustryName[] | null;
      const industry = Array.isArray(joined) ? joined[0] : joined;
      const name = industry?.name || "Uncategorized";
      const entry = industryMap.get(name) ?? { industry_name: name, industry_name_ar: industry?.name_ar ?? null, count: 0 };
      entry.count++;
      industryMap.set(name, entry);
    }
    const by_industry = Array.from(industryMap.values());

    // Conversion rate
    const converted = allLeads.filter((l) => l.status === "converted").length;
    const conversion_rate = total > 0 ? (converted / total) * 100 : 0;

    // Avg time to convert, in whole days; none while no lead became a shop
    // (a 0 read as "the same day").
    const convertedLeads = allLeads.flatMap((l) => (l.converted_at ? [{ created_at: l.created_at, converted_at: l.converted_at }] : []));
    let avg_time_to_convert_days: number | null = null;
    if (convertedLeads.length > 0) {
      const totalDays = convertedLeads.reduce((sum, l) => {
        const created = new Date(l.created_at).getTime();
        const convertedAt = new Date(l.converted_at).getTime();
        return sum + (convertedAt - created) / (1000 * 60 * 60 * 24);
      }, 0);
      avg_time_to_convert_days = Math.round(totalDays / convertedLeads.length);
    }

    // Total estimated revenue
    const total_estimated_revenue = allLeads
      .filter((l) => l.status !== "converted" && l.status !== "lost")
      .reduce((sum, l) => sum + (l.estimated_monthly_revenue || 0), 0);

    // Top employees
    const employeeStats = new Map<string, { leads_added: number; leads_converted: number }>();
    for (const l of allLeads) {
      const empId = l.assigned_to || l.created_by;
      if (!empId) continue;
      const stats = employeeStats.get(empId) || { leads_added: 0, leads_converted: 0 };
      stats.leads_added++;
      if (l.status === "converted") stats.leads_converted++;
      employeeStats.set(empId, stats);
    }

    // Fetch employee names
    const empIds = Array.from(employeeStats.keys());
    const { data: profiles, error: profilesError } = empIds.length > 0
      ? await supabase.from("user_profiles").select("id, display_name").in("id", empIds)
      : { data: [], error: null };
    if (profilesError) throw profilesError;

    const profileMap = new Map((profiles ?? []).map((p) => [p.id, p.display_name]));

    const top_employees = Array.from(employeeStats.entries())
      .map(([user_id, stats]) => ({
        user_id,
        display_name: profileMap.get(user_id) || null,
        ...stats,
        commission_earned: 0,
      }))
      // Most leads made shops first; on a tie (all 0 while nobody has
      // converted yet), the most leads added, never the order rows came in.
      .sort((a, b) => b.leads_converted - a.leads_converted || b.leads_added - a.leads_added)
      .slice(0, 10);

    // Monthly trends: this month and the five before it, on the Baghdad
    // calendar. A lead added at 00:30 on the 1st in Baghdad belongs to the new
    // month, though the UTC clock still shows the old one.
    const added = new Map<string, number>();
    const convertedIn = new Map<string, number>();
    for (const l of allLeads) {
      const addedMonth = monthOf(l.created_at);
      added.set(addedMonth, (added.get(addedMonth) ?? 0) + 1);
      if (l.converted_at) {
        const convertedMonth = monthOf(l.converted_at);
        convertedIn.set(convertedMonth, (convertedIn.get(convertedMonth) ?? 0) + 1);
      }
    }
    const monthly_trends = monthsEnding(monthOf(new Date()), 6).map((month) => ({
      month,
      added: added.get(month) ?? 0,
      converted: convertedIn.get(month) ?? 0,
    }));

    return NextResponse.json({
      total_leads: total,
      by_status,
      by_platform,
      by_tier,
      by_industry,
      conversion_rate: Math.round(conversion_rate * 10) / 10,
      avg_time_to_convert_days,
      total_estimated_revenue,
      top_employees,
      monthly_trends,
    });
  } catch (error) {
    console.error("Lead analytics error:", error);
    return NextResponse.json({ error: "Failed to fetch analytics" }, { status: 500 });
  }
}
