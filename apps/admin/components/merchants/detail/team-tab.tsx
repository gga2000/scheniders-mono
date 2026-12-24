"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import { CopyableText } from "@/components/shared/copyable-text";
import { cn } from "@/lib/utils";
import { formatCount, formatDay } from "@/lib/format";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";

interface TeamTabProps {
  team: MerchantDetail["team"];
}

const ROLE_ORDER: Record<string, number> = { owner: 0, admin: 1, manager: 2, staff: 3, employee: 3, member: 3 };
const ROLE_WORD: Record<string, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  // The merchant app's word for a staff member is "employee".
  staff: "Staff",
  employee: "Staff",
  member: "Staff",
};
const ROLE_WORD_AR: Record<string, string> = {
  owner: "صاحب المتجر",
  admin: "مدير",
  manager: "مسؤول",
  staff: "موظف",
  employee: "موظف",
  member: "موظف",
};
const STATUS_WORD: Record<string, string> = { invited: "Invited", inactive: "Removed", removed: "Removed", suspended: "Blocked" };
const STATUS_WORD_AR: Record<string, string> = { invited: "مدعو", inactive: "انشال", removed: "انشال", suspended: "محظور" };

/** When the member joined; for one who has not signed in to the shop yet, when they were added. */
function since(member: TeamTabProps["team"][number], lang: ConsoleLang = "en"): string {
  if (lang === "ar") {
    if (member.joined_at) return `انضم ${formatDay(member.joined_at, new Date(), "ar")}`;
    if (member.invited_at) return `انضاف ${formatDay(member.invited_at, new Date(), "ar")}، بعده ما دخل`;
    return "بعده ما دخل";
  }
  if (member.joined_at) return `Joined ${formatDay(member.joined_at)}`;
  if (member.invited_at) return `Added ${formatDay(member.invited_at)}, not signed in yet`;
  return "Not signed in yet";
}

/** "عضو فعّال واحد"، "عضوين فعّالين"، "3 أعضاء فعّالين"، "12 عضو فعّال". */
function activeAr(n: number): string {
  if (n === 1) return "عضو فعّال واحد";
  if (n === 2) return "عضوين فعّالين";
  if (n >= 3 && n <= 10) return `${formatCount(n)} أعضاء فعّالين`;
  return `${formatCount(n)} عضو فعّال`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  return name.charAt(0).toUpperCase() || "?";
}

/** The shop's people, owner first: name, email, role and since when, in words. */
export function TeamTab({ team }: TeamTabProps) {
  const lang = useConsoleLang();
  const t = useT();
  if (team.length === 0) {
    return (
      <section className="pastel-card p-5" aria-label={t("Team", "الفريق")}>
        <p className="text-[15px] font-semibold text-foreground">{t("This shop has no members", "هذا المتجر ما بيه أعضاء")}</p>
        <p className="mt-1 text-[13px] text-foreground/70">
          {t(
            "Every shop should have at least its owner. Nobody can sign in to this one.",
            "كل متجر لازم يكون بيه صاحبه على الأقل. محد يكدر يدخل لهذا المتجر.",
          )}
        </p>
      </section>
    );
  }

  const sorted = [...team].sort((a, b) => {
    const byRole = (ROLE_ORDER[a.role.toLowerCase()] ?? 4) - (ROLE_ORDER[b.role.toLowerCase()] ?? 4);
    if (byRole !== 0) return byRole;
    return (a.joined_at ?? a.invited_at ?? "").localeCompare(b.joined_at ?? b.invited_at ?? "");
  });
  const active = team.filter((member) => member.status === "active").length;

  return (
    <section className="pastel-card p-5" aria-label={t("Team", "الفريق")}>
      <h2 className="mb-2 text-[13px] font-semibold text-foreground/70">
        {lang === "ar" ? activeAr(active) : `${formatCount(active)} active ${active === 1 ? "member" : "members"}`}
        {team.length > active && t(` of ${formatCount(team.length)}`, ` من ${formatCount(team.length)}`)}
      </h2>
      <ul className="divide-y divide-[var(--card-border)]">
        {sorted.map((member) => {
          const profile = member.user_profiles;
          const email = profile?.email ?? null;
          const name = profile?.display_name?.trim() || email?.split("@")[0] || t("No name", "بلا اسم");
          const role = (lang === "ar" ? ROLE_WORD_AR : ROLE_WORD)[member.role.toLowerCase()] ?? member.role;
          const status = (lang === "ar" ? STATUS_WORD_AR : STATUS_WORD)[member.status] ?? member.status;
          const inactive = member.status !== "active";
          return (
            <li key={member.id} className="flex items-center gap-3 py-3">
              {profile?.avatar_url ? (
                <ThumbImg size={36} src={profile.avatar_url} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
              ) : (
                <span
                  aria-hidden
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-foreground/[0.08] text-[13px] font-semibold text-foreground/70"
                >
                  {initials(name)}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p
                  className={cn("truncate text-[15px] font-semibold", inactive ? "text-foreground/70" : "text-foreground")}
                  title={inactive ? `${name} · ${status}` : name}
                >
                  {name}
                  {inactive && (
                    <span className="text-[13px] font-normal text-foreground/70"> · {status}</span>
                  )}
                </p>
                {email ? (
                  <CopyableText value={email} className="text-[13px] text-foreground/70" />
                ) : (
                  <p className="text-[13px] text-foreground/70">{t("No email", "ماكو إيميل")}</p>
                )}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[13px] font-semibold text-foreground">{role}</p>
                <p className="text-[13px] tabular-nums text-foreground/70">{since(member, lang)}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
