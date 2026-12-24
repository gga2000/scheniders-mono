"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { Building2, Users } from "lucide-react";
import { PageHead, SkeletonRows } from "@/components/shared/kit";
import { LeadIndustryManager } from "@/components/leads/lead-industry-manager";
import { PaymentDetailsCard, paymentDetailsQuery } from "@/components/settings/payment-details-card";
import { DemoStoreCard } from "@/components/settings/demo-store-card";
import { GoalLineCard } from "@/components/settings/goal-line-card";
import { SignupWhatsAppCard, signupWhatsAppQuery } from "@/components/settings/signup-whatsapp-card";
import { hasPermission } from "@/lib/admin-permissions";
import { roleLabel } from "@/lib/admin-access";

const SMALL_BUTTON =
  "shrink-0 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/5";

/** A quiet heading over the cards that belong together. */
function GroupTitle({ children }: { children: string }) {
  return <p className="px-1 pt-2 text-[13px] font-semibold text-foreground/70 !mb-2">{children}</p>;
}

// The rows of `admin_settings` are storage that other code reads (the leads
// table layout, the top-up payment details shops see): JSON objects, not text.
// Printing one as text crashed this page, so it does not list them; the one
// staff edits here (how shops pay us, WhatsApp at signup) have their own forms.

export default function SettingsPage() {
  const { user, role, isLoading } = useAdminAuth();
  // Every industries write needs it (api/industries): without it, Manage ended in a refusal.
  const canEditSettings = role ? hasPermission(role, "update_settings") : false;
  const [isIndustriesOpen, setIsIndustriesOpen] = useState(false);
  // Both are read by every staff member; start them now, not after the role.
  // In the browser only: the server render holds no session to read them with.
  const queryClient = useQueryClient();
  useEffect(() => {
    void queryClient.prefetchQuery(paymentDetailsQuery);
    void queryClient.prefetchQuery(signupWhatsAppQuery);
  }, [queryClient]);

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* Header */}
      <PageHead title="Settings" />

      {/*
        The cards wait for the person's role: who may edit, and whether the
        demo store card is theirs, decide each card's height. Drawn earlier,
        the demo card dropped in 1.4 s later and pushed the page down. Their
        reads start above, so waiting costs no time.
      */}
      {isLoading ? (
        <SkeletonRows count={3} row="h-[260px]" />
      ) : (
        <>
          <GroupTitle>Shops see this</GroupTitle>
          <PaymentDetailsCard canEdit={canEditSettings} />

          {/* Store industries */}
          <div className="pastel-card p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-foreground/5 flex items-center justify-center">
                  <Building2 className="w-4 h-4 text-foreground/70" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Store industries
                  </h2>
                  <p className="text-xs text-foreground/70">
                    What a new shop can say it sells, when its owner makes the store.{" "}
                    {canEditSettings ? "A change shows to the next owner who signs up." : "Only a super admin can change them."}
                  </p>
                </div>
              </div>
              {canEditSettings && (
                <button
                  onClick={() => setIsIndustriesOpen(true)}
                  className={SMALL_BUTTON}
                >
                  Manage
                </button>
              )}
            </div>
          </div>

          <GroupTitle>WhatsApp</GroupTitle>
          <SignupWhatsAppCard canEdit={canEditSettings} />

          <GroupTitle>This console</GroupTitle>
          <GoalLineCard canEdit={canEditSettings} />

          {role && hasPermission(role, "manage_demo_store") && <DemoStoreCard />}

          {canEditSettings && (
            <LeadIndustryManager isOpen={isIndustriesOpen} onClose={() => setIsIndustriesOpen(false)} />
          )}

          <div className="pastel-card flex items-center justify-between gap-4 p-6">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-foreground/5">
                <Users className="h-4 w-4 text-foreground/70" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">People and access</h2>
                <p className="text-xs text-foreground/70">
                  {user?.email ? `You are signed in as ${user.email}${role ? `, ${roleLabel(role).toLowerCase()}` : ""}. ` : ""}
                  Who works here and what each may do is on Team.
                </p>
              </div>
            </div>
            <Link href="/team" className={SMALL_BUTTON}>
              Open Team
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
