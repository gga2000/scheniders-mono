"use client";

import { useState } from "react";
import { ChevronRight, KeyRound, Link2, type LucideIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";
import { GoogleInvitesCard } from "../google-invites-card";
import { LinkMemberGoogleCard } from "../link-member-google-card";

interface AddMemberDialogProps {
    memberCount: number;
    onClose: () => void;
    /** Someone joined or came back: the list reads again. */
    onMembersChanged: () => void;
    /** Opens the form that makes a login with an email and a password. */
    onCreateLogin: () => void;
}

/**
 * Everything about letting someone in, behind «Add member»: the join link
 * first (it is how most people come in), then the two less common ways.
 */
export function AddMemberDialog({ memberCount, onClose, onMembersChanged, onCreateLogin }: AddMemberDialogProps) {
    const { t } = useLanguage();
    const [linking, setLinking] = useState(false);

    return (
        <Dialog open onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="md:max-w-2xl" data-testid="add-member-dialog">
                <DialogHeader className="mb-4 pr-10">
                    <DialogTitle>{t(linking ? "team.link.title" : "team.addMember")}</DialogTitle>
                    <DialogDescription className="text-left" dir="auto">
                        {t(linking ? "team.link.desc" : "team.invite.cardDesc")}
                    </DialogDescription>
                </DialogHeader>
                {linking ? (
                    <>
                        <LinkMemberGoogleCard inDialog />
                        <button
                            type="button"
                            onClick={() => setLinking(false)}
                            className="mt-5 text-left text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                        >
                            {t("team.add.back")}
                        </button>
                    </>
                ) : (
                    <>
                        <GoogleInvitesCard inDialog onMembersChanged={onMembersChanged} memberCount={memberCount} />
                        <div className="mt-5 divide-y divide-[var(--card-border)] border-t border-[var(--card-border)]">
                            <OtherWay icon={KeyRound} label={t("team.add.withPassword")} hint={t("team.add.withPasswordHint")} onClick={onCreateLogin} />
                            <OtherWay icon={Link2} label={t("team.link.title")} hint={t("team.add.linkHint")} onClick={() => setLinking(true)} />
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

function OtherWay({ icon: Icon, label, hint, onClick }: { icon: LucideIcon; label: string; hint: string; onClick: () => void }) {
    return (
        <button type="button" onClick={onClick} className="group flex w-full items-center gap-3 py-3 text-left">
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-foreground"><bdi>{label}</bdi></span>
                <span className="block text-xs text-muted-foreground"><bdi>{hint}</bdi></span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </button>
    );
}
