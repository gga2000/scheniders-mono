"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useLanguage } from "@/hooks/use-language";
import { useAuth } from "@/components/auth/auth-provider";
import { CommandCenter } from "@/components/store-command-center";
import { resolveShopIdentity, type StoreConfigV2 } from "@scheniders/shared";
import { needsStoreOnboarding } from "@/lib/store-onboarding-state";
import { ContactSupportButton } from "@/components/support/contact-support-button";

export default function StoreBuilderPage() {
    const { tenantId, role } = useAuth();
    const { t } = useLanguage();
    const router = useRouter();

    const { data: tenant, isLoading, isError } = useQuery({
        queryKey: ["tenant-store", tenantId],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("tenants")
                .select("id, slug, business_name, store_config, status, store_config_v2, store_config_v2_draft, contact_phone")
                .eq("id", tenantId!)
                .maybeSingle();
            if (error) throw error;
            return data as {
                id: string;
                slug: string;
                business_name: string;
                store_config: Record<string, unknown> | null;
                contact_phone: string | null;
                status: string | null;
                store_config_v2: StoreConfigV2 | null;
                store_config_v2_draft: StoreConfigV2 | null;
            };
        },
        enabled: !!tenantId,
    });

    // A genuinely fresh store (no published config AND no draft) hasn't been
    // built yet — send the merchant through the onboarding wizard instead of
    // an empty Command Center. Mirrors the wizard's own seed guard.
    //
    // Not a shop's admins: the setup guide walks them through the same first
    // steps (name and logo on its own card, then publishing from the editor),
    // and it is switched off on the wizard, so its welcome flashed here and
    // vanished (Ali, 3 Dec). They stay on this page under the guide; the
    // wizard is still one press away (header, preview and health cards).
    const guideRunsSetup = role === "admin";
    const isFreshStore =
        !!tenant && !guideRunsSetup && needsStoreOnboarding(tenant.store_config_v2, tenant.store_config_v2_draft);

    useEffect(() => {
        if (isFreshStore) router.replace("/store/onboarding");
    }, [isFreshStore, router]);

    // Wait for the role too: it decides whether a fresh store goes to the wizard.
    if (isLoading || !role || isFreshStore) {
        return (
            <div className="flex items-center justify-center py-20 text-muted-foreground">
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                {t("store.loading")}
            </div>
        );
    }

    if (isError) {
        return (
            <div role="alert" className="text-center py-20 text-red-600 dark:text-red-400">
                {t("store.loadError")}
            </div>
        );
    }

    if (!tenant) {
        return (
            <div className="flex flex-col items-center gap-4 py-20 text-center text-muted-foreground">
                <p>{t("store.notFound")}</p>
                <ContactSupportButton errorCode="store.notFound" errorMessage={t("store.notFound")} />
            </div>
        );
    }

    return (
        <CommandCenter
            // The name the live store shows, else the sign-up one (the shop-identity rule).
            tenant={{
                ...tenant,
                business_name: resolveShopIdentity({
                    identityName: tenant.store_config_v2?.brand_kit?.identity?.name,
                    businessName: tenant.business_name,
                }).name,
            }}
            tenantId={tenantId!}
        />
    );
}
