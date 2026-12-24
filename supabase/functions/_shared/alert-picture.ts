// supabase/functions/_shared/alert-picture.ts
//
// The product picture of a phone alert, small. The phone shows it at 256 px and
// drops anything over 2 MB, while a shop's photo can be 2.4 MB: that alert came
// with no picture at all, and lighter photos cost the phone's data at full size.
// The merchant app's own image resizer serves the same photo at 11 to 36 KB.

/** Must stay a size and quality the merchant app allows (apps/platform/next.config.ts, images). */
const WIDTH = 256;
const QUALITY = 75;

const STORED = /^https:\/\/[a-z0-9]+\.supabase\.co\/storage\/v1\/object\/public\//;

export function alertPicture(url: string, app: string): string {
    // Only our own storage goes through the resizer; it refuses every other host.
    if (!STORED.test(url)) return url;
    return `${app}/_next/image?url=${encodeURIComponent(url)}&w=${WIDTH}&q=${QUALITY}`;
}
