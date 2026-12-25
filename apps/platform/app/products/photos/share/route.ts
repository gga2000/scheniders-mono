import { NextResponse } from "next/server";

/**
 * Where the phone's Share button sends photos (public/manifest.json). The
 * service worker answers it on the phone; it only gets here when the worker is
 * not running yet, and then the photos have to be picked on the page.
 */
export function POST(): NextResponse {
    return new NextResponse(null, { status: 303, headers: { Location: "/products/photos?shared=missed" } });
}

export function GET(): NextResponse {
    return new NextResponse(null, { status: 303, headers: { Location: "/products/photos" } });
}
