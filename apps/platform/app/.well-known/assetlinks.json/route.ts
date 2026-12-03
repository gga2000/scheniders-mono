// apps/platform/app/.well-known/assetlinks.json/route.ts
//
// Digital Asset Links: tells Android that the Fermi app (com.usefermi.app)
// signed with these keys may show this site full screen, without Chrome's
// address bar (Trusted Web Activity). Public by design.

import { NextResponse } from "next/server";
import { ANDROID_PACKAGE, ANDROID_SIGNING_SHA256 } from "@/lib/android-app";

export const dynamic = "force-static";

export function GET(): NextResponse {
    return NextResponse.json([
        {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: {
                namespace: "android_app",
                package_name: ANDROID_PACKAGE,
                sha256_cert_fingerprints: ANDROID_SIGNING_SHA256,
            },
        },
    ]);
}
