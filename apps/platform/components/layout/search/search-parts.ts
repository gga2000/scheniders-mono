/**
 * What the top search needs once it is used: the words of every page and
 * setting, how they are matched, and the rows. The bar is on every page, so
 * this is downloaded apart from it (global-search.tsx): once the page is
 * quiet, or when the pointer reaches the bar.
 */
export { SETTINGS_SECTION_ICONS } from "@/components/settings/settings-icons";
export { likelyMeant } from "@/lib/keyboard-layout";
export { quickFindEntries } from "@/lib/quick-find";
export { listRows } from "./list-rows";
export { SearchList } from "./search-list";
export { foundResults, resultRow } from "./search-rows";
