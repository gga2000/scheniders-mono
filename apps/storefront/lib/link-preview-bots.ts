// =====================================================================
// Crawlers that read a page's <head> once and run nothing
// =====================================================================
// Next sends a page's tags after its shell when they are slow to resolve, and
// in the <head> only for the readers it knows cannot wait. Its own list
// (next/dist/shared/lib/router/utils/html-bots) misses apps our merchants
// share links in, and setting the option replaces that list, so it is
// repeated here. link-preview-bots.test.ts fails when Next's list grows.
// =====================================================================

const NEXT_DEFAULT =
  "[\\w-]+-Google|Google-[\\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight";

/**
 * TikTok (two names), Telegram, Snapchat, Pinterest, Meta's fetchers. Each is
 * the crawler's full name: the apps' own browsers say "TikTok", "Snapchat" or
 * "Pinterest" too, and a shopper from an ad must not wait for a page's tags.
 */
const SHARED_IN_IRAQ =
  "TikTokSpider|Bytespider|TelegramBot|Snap URL Preview|Pinterestbot|meta-externalagent|meta-externalfetcher";

export const LINK_PREVIEW_BOTS = new RegExp(`${NEXT_DEFAULT}|${SHARED_IN_IRAQ}`, "i");
