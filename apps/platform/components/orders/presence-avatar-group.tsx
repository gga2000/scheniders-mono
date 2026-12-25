"use client";

import { ThumbImg } from "@scheniders/ui/thumb-img";
import { usePresence } from "@/hooks/use-presence";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/hooks/use-language";
import { UserCircle } from "lucide-react";
import { usePlanFeature } from "@/hooks/use-plan-feature";

interface PresenceAvatarGroupProps {
    orderId: string;
    showLimit?: number;
    className?: string;
}

/**
 * Who else has this order open. Seeing each other is Team's (team.activity,
 * round 7): on Start nothing shows and no live channel opens.
 */
export function PresenceAvatarGroup(props: PresenceAvatarGroupProps) {
    const { allowed } = usePlanFeature("team.activity");
    if (!allowed) return null;
    return <PresenceAvatars {...props} />;
}

function PresenceAvatars({ orderId, showLimit = 3, className }: PresenceAvatarGroupProps) {
    const { t } = useLanguage();
    const { otherUsers, isConnected } = usePresence(orderId);

    if (!isConnected || otherUsers.length === 0) return null;

    const visibleUsers = otherUsers.slice(0, showLimit);
    const overflowCount = otherUsers.length - showLimit;

    return (
        <div
            className={cn("flex items-center -space-x-2 overflow-hidden py-1 px-1", className)}
            role="group"
            aria-label={t("orders.ui.viewersLabel")}
        >
            {visibleUsers.map((user) => (
                <div
                    key={user.id}
                    className="relative group cursor-help transition-transform hover:z-10 hover:scale-105"
                    title={`${user.display_name} (${user.role}) is viewing this page`}
                >
                    <div className="w-8 h-8 rounded-full border-2 border-white dark:border-gray-800 bg-gray-100 dark:bg-white/10 flex items-center justify-center overflow-hidden shadow-sm">
                        {user.avatar_url ? (
                            <picture>
                                <ThumbImg
                                    size={32}
                                    loading="lazy"
                                    decoding="async"
                                    // High priority for avatars as they represent live presence
                                    fetchPriority="high"
                                    src={user.avatar_url}
                                    alt={user.display_name}
                                    className="w-full h-full object-cover"
                                />
                            </picture>
                        ) : (
                            <UserCircle className="w-5 h-5 text-gray-400" />
                        )}
                    </div>
                    {/* Online indicator */}
                    <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-green-500 border-2 border-white dark:border-gray-800 rounded-full animate-pulse"></div>
                </div>
            ))}

            {overflowCount > 0 && (
                <div
                    className="w-8 h-8 rounded-full border-2 border-white dark:border-gray-800 bg-gray-50 dark:bg-gray-700 flex items-center justify-center text-xs font-medium text-gray-500 dark:text-gray-300 shadow-sm cursor-help"
                    title={`${overflowCount} more users online`}
                >
                    +{overflowCount}
                </div>
            )}

            {otherUsers.length > 0 && (
                <div className="ml-3 text-xs text-muted-foreground hidden sm:block">
                    {t("orders.ui.viewingNow")}
                </div>
            )}
        </div>
    );
}
