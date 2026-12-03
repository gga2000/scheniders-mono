import type { Metadata } from "next";
import { AndroidInstallPage } from "@/components/android/android-install-page";

export const metadata: Metadata = { title: "Fermi app for Android" };

/** Public: the Settings QR opens this on a phone that may not be signed in yet. */
export default function AndroidPage() {
    return <AndroidInstallPage />;
}
