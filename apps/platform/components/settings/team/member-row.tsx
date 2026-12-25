"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { Switch } from "@scheniders/ui/switch";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { formatBaghdadDate } from "@/lib/customer-format";
import { formatTime, getOrderAge } from "@/lib/order-format-utils";
import { ROLE_CONFIG, isUserOnline, type UserProfile } from "./team-shared";

interface MemberRowProps {
    member: UserProfile;
    onToggle: () => void;
    onManage: () => void;
}

/**
 * One member: who they are, what they may do, when they were last here, and
 * whether they can get in. The row takes its shape from the list's own width
 * (members-panel.tsx), which the open side bar changes at any window size.
 */
export function MemberRow({ member, onToggle, onManage }: MemberRowProps) {
    const { t, language } = useLanguage();
    const name = member.display_name || member.email.split("@")[0];
    const online = isUserOnline(member.last_login_at);
    const lastSeen = online ? t("team.stat.online") : member.last_login_at ? getOrderAge(member.last_login_at, language) : t("team.neverIn");
    const lastSeenColor = online ? "font-medium text-emerald-700 dark:text-emerald-400" : "text-muted";
    const { icon: RoleIcon, color } = ROLE_CONFIG[member.role];

    return (
        <li
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 px-5 py-3.5 transition-colors hover:bg-[var(--card-bg-hover)] lg:px-6 @min-[640px]/members:grid-cols-[minmax(0,1fr)_7rem_8rem_auto] @min-[860px]/members:grid-cols-[minmax(0,1fr)_7rem_9rem_8rem_auto]"
            data-testid={`member-${member.id}`}
        >
            <div className={cn("flex min-w-0 items-center gap-3", !member.is_active && "opacity-55")}>
                <div className="relative shrink-0">
                    <div className="flex size-11 items-center justify-center overflow-hidden rounded-full bg-stone-200 text-[15px] font-semibold text-stone-700 dark:bg-white/10 dark:text-stone-200">
                        {member.avatar_url ? (
                            <ThumbImg size={44} loading="lazy" decoding="async" src={member.avatar_url} alt="" className="h-full w-full object-cover" />
                        ) : (
                            name[0]?.toUpperCase()
                        )}
                    </div>
                    {online && <span className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-[var(--card-bg)] bg-emerald-500" />}
                </div>
                <div className="min-w-0">
                    <p className="truncate text-[15px] font-semibold text-foreground"><bdi>{name}</bdi></p>
                    <p className="truncate text-[12.5px] text-muted" dir="ltr">{member.email}</p>
                    <p className={cn("truncate text-[12px] @min-[860px]/members:hidden", lastSeenColor)}><bdi>{lastSeen}</bdi></p>
                </div>
            </div>

            <span className={cn("inline-flex w-fit items-center gap-1.5 @max-[640px]/members:order-1 rounded-full px-2.5 py-1 text-[12px] font-medium", color)}>
                <RoleIcon className="size-3.5" aria-hidden="true" />
                {t(`team.role.${member.role}`)}
            </span>

            <span
                className={cn("text-[13px] @max-[860px]/members:hidden", lastSeenColor)}
                title={member.last_login_at ? `${formatBaghdadDate(member.last_login_at, language)} ${formatTime(member.last_login_at, language)}` : undefined}
            >
                <bdi>{lastSeen}</bdi>
            </span>

            <label
                className="flex w-fit cursor-pointer items-center gap-2 text-[13px] text-foreground @max-[640px]/members:order-1"
                title={t(member.is_active ? "team.status.deactivateHint" : "team.status.reactivateHint")}
            >
                <Switch checked={member.is_active} onCheckedChange={onToggle} aria-label={t("team.memberSwitch", { name })} className="data-[state=checked]:bg-emerald-600" />
                {t(member.is_active ? "team.status.active" : "team.status.inactive")}
            </label>

            <button
                type="button"
                onClick={onManage}
                className="rounded-full border border-[var(--card-border)] px-3.5 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:border-stone-400"
            >
                {t("team.manage")}
            </button>
        </li>
    );
}
