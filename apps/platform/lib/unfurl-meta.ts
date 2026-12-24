// apps/platform/lib/unfurl-meta.ts
//
// Title, description and image of a page a chat link points at, read from its
// HTML (no DOM). The page is a stranger's and can be shaped to be slow to
// read, so every step here walks the text once: a pattern such as
// `<meta[^>]+name=` retried from each `<meta` in a page of nothing but
// `<meta <meta <meta` held the server for seconds.

import type { UnfurlResult } from "@/types/chat";

/** Longest single tag worth reading. */
const MAX_TAG_CHARS = 4_000;

function decodeEntities(s: string): string {
    return s
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, "'")
        .replace(/&#x2F;/gi, "/")
        .replace(/&nbsp;/g, " ")
        .trim();
}

/** Every `<meta …>` tag, in page order. */
function metaTags(html: string): string[] {
    const tags: string[] = [];
    const opening = /<meta\b/gi;
    while (opening.exec(html)) {
        const start = opening.lastIndex;
        const end = html.indexOf(">", start);
        if (end < 0) break;
        if (end - start <= MAX_TAG_CHARS) tags.push(html.slice(start, end));
        opening.lastIndex = end + 1;
    }
    return tags;
}

/** The text of the page's first `<title>`, or "" when it has none. */
function titleText(html: string): string {
    const open = html.search(/<title\b/i);
    if (open < 0) return "";
    const start = html.indexOf(">", open);
    if (start < 0) return "";
    const text = html.slice(start + 1);
    const close = text.search(/<\/title>/i);
    return close < 0 ? "" : decodeEntities(text.slice(0, close));
}

/** The `content` of the first tag whose property or name is `key`. */
function metaContent(tags: string[], key: string): string | null {
    // Either attribute order: property/name before or after content.
    const named = new RegExp(`\\s(?:property|name)=["']${key}["']`, "i");
    const tag = tags.find((t) => named.test(t));
    const content = tag?.match(/content=["']([^"']*)["']/i)?.[1];
    return content ? decodeEntities(content) : null;
}

export function extractMeta(html: string, pageUrl: URL): Omit<UnfurlResult, "url"> {
    const head = html.slice(0, 200_000); // meta lives in <head>.

    const tags = metaTags(head);
    const titleTag = titleText(head);
    const title =
        metaContent(tags, "og:title") ??
        metaContent(tags, "twitter:title") ??
        (titleTag.length ? titleTag : null);

    const description =
        metaContent(tags, "og:description") ??
        metaContent(tags, "twitter:description") ??
        metaContent(tags, "description") ??
        null;

    const rawImage =
        metaContent(tags, "og:image") ??
        metaContent(tags, "og:image:url") ??
        metaContent(tags, "twitter:image") ??
        null;

    let image: string | null = null;
    if (rawImage) {
        try {
            const abs = new URL(rawImage, pageUrl);
            if (abs.protocol === "http:" || abs.protocol === "https:") {
                image = abs.toString();
            }
        } catch {
            image = null;
        }
    }

    return {
        title: title && title.length ? title.slice(0, 300) : null,
        description: description && description.length ? description.slice(0, 500) : null,
        image,
    };
}
