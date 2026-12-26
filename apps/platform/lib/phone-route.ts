// The phone app's own pages live in app/phone and are served at the computer
// pages' addresses (next.config.ts looks at what the browser calls itself). So
// a phone downloads its own page's code and nothing of the computer's, and is
// drawn the phone's page before that code is in. No address shows the folder.

/** A window narrower than this is a phone's (md in Tailwind). */
export const PHONE_WIDTH = 768;

/** The folder under app/ that holds the phone pages. */
export const PHONE_SEGMENT = "phone";

/** The addresses that have a page of their own for phones, as their folders are named. */
export const PHONE_ROUTES = ["/dashboard", "/orders", "/products", "/products/new", "/products/[id]/edit", "/customers", "/customers/[phone]", "/finances", "/settings", "/more"] as const;

/**
 * Which visits get them. What the browser calls itself decides, so the page
 * still comes ready made from the edge. It is only a first guess: the page
 * itself goes by the window's width, and an iPad, which can call itself a
 * phone, has a wide one.
 */
export function phoneRewrites() {
    return PHONE_ROUTES.map((folder) => ({
        // A folder's [id] is :id in a rewrite. A rewrite comes before the pages that
        // have a name of their own, so /customers/win-back is kept out by its missing digit.
        source: folder.replace("[phone]", ":phone([^/]*\\d[^/]*)").replace("[id]", ":id"),
        has: [{ type: "header" as const, key: "user-agent", value: ".*Mobi.*" }],
        missing: [{ type: "header" as const, key: "user-agent", value: ".*iPad.*" }],
        destination: `/${PHONE_SEGMENT}${folder.replace(/\[(\w+)\]/g, ":$1")}`,
    }));
}

/** The address a merchant sees for `pathname`: without the phone pages' folder. */
export function appPath(pathname: string | null): string {
    const path = pathname ?? "";
    return path.startsWith(`/${PHONE_SEGMENT}/`) ? path.slice(PHONE_SEGMENT.length + 1) : path;
}
