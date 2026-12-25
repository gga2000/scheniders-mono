import { ar } from "@/lib/i18n-ar";

/*
 * The Arabic texts this page has. Here, and so in development and in tests,
 * that is all of them. A production build puts another file in this one's place
 * (next.config.ts), which starts with the texts of the frame around every page;
 * each page's code then adds its own (lib/page-texts/sort.ts).
 */

export const pageTexts: Record<string, string> = ar;

/** Whether `pageTexts` is the whole dictionary. */
export const HAS_ALL_TEXTS: boolean = true;
