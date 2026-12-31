import type { Metadata, Viewport } from "next";
import { SignupsView } from "@/components/signups/signups-view";

export const metadata: Metadata = { title: "Sign-ups · Fermi Admin" };

export const viewport: Viewport = { themeColor: "#1D1715" };

/**
 * The phone app's first page (apps/android/admin): new shops and the switch for
 * alerts on this phone. Outside the console's frame, which is made for a desk.
 */
export default function SignupsPage() {
  return <SignupsView />;
}
