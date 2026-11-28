"use client";
import { ChatAvatar } from "./chat-avatar";
import { useOnlineTeammates } from "@/hooks/chat/use-tenant-presence";
import { useLanguage } from "@/components/providers/language-provider";

/**
 * Who on the team has the app open right now, at the top of the chat list.
 * Tap a face to message them. This replaced the separate live-team button in
 * the top bar (Ali, 28 Nov), so the bar keeps one chat button.
 */
export function OnlineTeammatesStrip({
    onMessage,
    busyId,
}: {
    onMessage: (userId: string) => void;
    busyId: string | null;
}) {
    const teammates = useOnlineTeammates();
    const { t } = useLanguage();
    const anyone = teammates.length > 0;

    return (
        <div className="px-3 pb-2" data-testid="chat-online-strip">
            <div className="flex items-center gap-1.5 px-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                    {anyone && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60" />}
                    <span className={`relative inline-flex h-2 w-2 rounded-full ${anyone ? "bg-green-500" : "bg-foreground/20"}`} />
                </span>
                {t("chat.presence.onlineNow", "Online now")}
                {anyone && <span className="ml-auto tabular-nums">{teammates.length}</span>}
            </div>
            {anyone ? (
                <div className="flex gap-0.5 overflow-x-auto scrollbar-hide">
                    {teammates.map((u) => {
                        const label = `${t("chat.presence.message", "Message")} ${u.display_name}`;
                        return (
                            <button
                                key={u.id}
                                type="button"
                                onClick={() => onMessage(u.id)}
                                disabled={busyId === u.id}
                                title={u.activity ? `${u.display_name} · ${u.activity}` : u.display_name}
                                aria-label={label}
                                className="flex w-14 shrink-0 flex-col items-center gap-1 rounded-lg px-1 py-1.5 transition-colors hover:bg-foreground/5 active:scale-95 disabled:opacity-60"
                            >
                                <ChatAvatar
                                    userId={u.id}
                                    name={u.display_name}
                                    avatarUrl={u.avatar_url}
                                    size="md"
                                    status={u.status}
                                    showStatus
                                />
                                <span className="w-full truncate text-center text-[11px] leading-tight text-foreground/80">
                                    {u.display_name.split(" ")[0]}
                                </span>
                            </button>
                        );
                    })}
                </div>
            ) : (
                <p className="px-1 text-[11px] text-muted-foreground">{t("chat.presence.empty", "No one else online")}</p>
            )}
        </div>
    );
}
