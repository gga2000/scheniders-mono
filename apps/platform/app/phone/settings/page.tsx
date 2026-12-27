"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { SettingsOutline } from "@/components/mobile/settings/settings-outline";
import { PhoneSettingsPage } from "@/components/mobile/settings/phone-settings-page";
import { useIsMobile } from "@/hooks/use-mobile";
import { opensFullPage } from "@/lib/phone-app";
import { PageSkeleton } from "@scheniders/ui/skeletons";

// The computer's page: asked for by name, and for a phone turned sideways (lib/phone-route.ts).
const SettingsPage = dynamic(() => import("@/app/settings/page"), { loading: () => <PageSkeleton /> });

/** /settings on a phone. */
export default function PhoneSettingsRoute() {
    return (
        <Suspense fallback={<SettingsOutline />}>
            <Entry />
        </Suspense>
    );
}

function Entry() {
    const isMobile = useIsMobile();
    const full = opensFullPage(useSearchParams());
    return isMobile && !full ? <PhoneSettingsPage /> : <SettingsPage />;
}
