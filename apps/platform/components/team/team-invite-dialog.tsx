"use client";

import Link from "next/link";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { GoogleInvitesCard } from "@/components/settings/google-invites-card";
import { useLanguage } from "@/hooks/use-language";
import { settingsHref } from "@/lib/settings-sections";

/**
 * The invite on /team (new-merchant test C9): the same invite card as
 * Settings › Team (WhatsApp or email join link, the plan's seats, pending
 * invites), so both pages invite the same way and /api/team/invite checks
 * both alike. Roles and the rest of the team settings stay in Settings.
 */
export function TeamInviteDialog({
    onClose,
    onMembersChanged,
    memberCount,
}: {
    onClose: () => void;
    /** A member came back (an old invite restored): the roster reads again. */
    onMembersChanged: () => void;
    memberCount: number;
}) {
    const { t } = useLanguage();
    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="md:max-w-2xl" data-testid="team-invite-dialog">
                <DialogHeader className="mb-4 pr-10">
                    <DialogTitle>{t("team.invite.cardTitle")}</DialogTitle>
                    <DialogDescription className="text-left" dir="auto">
                        {t("team.invite.cardDesc")}
                    </DialogDescription>
                </DialogHeader>
                <GoogleInvitesCard inDialog onMembersChanged={onMembersChanged} memberCount={memberCount} />
                <Link
                    href={settingsHref("team", "team-members")}
                    onClick={onClose}
                    className="mt-5 inline-block text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                    {t("team.page.inviteSettings")}
                </Link>
            </DialogContent>
        </Dialog>
    );
}
