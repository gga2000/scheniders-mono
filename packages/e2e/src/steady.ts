import type { Page } from "@playwright/test";
import type { Shop } from "./shop";

/** The page of someone who asked their device for less motion: moving parts stand still from the start. */
export async function still(opening: Promise<Page>): Promise<Page> {
    const page = await opening;
    await page.emulateMedia({ reducedMotion: "reduce" });
    return page;
}

/**
 * Makes a page look the same on every run. The apps run on the real clock and
 * number their orders by the day, so what differs from run to run (times,
 * dates, order numbers, phones, the shop's address) is written over with one
 * fixed value of the same shape. Fonts and pictures are waited for.
 */
export async function steady(page: Page, shop?: Shop): Promise<void> {
    // A button under the resting mouse is drawn pressed or lit.
    await page.mouse.move(0, 0);
    await page.evaluate(async (slug) => {
        await document.fonts.ready;
        const shown = [...document.images].filter((image) => {
            const box = image.getBoundingClientRect();
            return box.width > 0 && box.bottom > 0 && box.top < innerHeight;
        });
        await Promise.all(shown.map((image) => image.complete || new Promise((done) => ["load", "error"].forEach((event) => image.addEventListener(event, done)))));

        const months = "كانون الثاني|شباط|آذار|نيسان|أيار|حزيران|تموز|آب|أيلول|تشرين الأول|تشرين الثاني|كانون الأول|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec";
        const fixed: [RegExp, string][] = [
            [/\b\d{10}\b(?=\D|$)/g, "4261224001"],
            [/(\+?964|0)?77\d{8}\b/g, "07700000000"],
            [/077\d \d{3} \d{4}/g, "0770 000 0000"],
            [/\b100\d{3}\b/g, "100001"],
            [/\b20\d\d([/-])\d{1,2}\1\d{1,2}\b/g, "2026/12/24"],
            [/\b\d{1,2}([/-])\d{1,2}\1(20)?\d\d\b/g, "24/12/2026"],
            [new RegExp(`\\d{1,2} (${months})[a-z]*,?( 20\\d\\d)?`, "g"), "24 كانون الأول 2026"],
            [new RegExp(`(${months})[a-z]*,? 20\\d\\d`, "g"), "كانون الأول 2026"],
            [/السبت|الأحد|الاثنين|الإثنين|الثلاثاء|الأربعاء|الجمعة/g, "الخميس"],
            [/\b(Sun|Mon|Tue|Wed|Fri|Sat)\b/g, "Thu"],
            [/\b\d{1,2}:\d{2}(:\d{2})?(\s?(ص|م|AM|PM|am|pm))?/g, "10:00"],
            [/قبل (\d+ )?(ثانية|ثواني|ثوان|دقيقة|دقيقتين|دقائق)|هسه|الآن/g, "هسه"],
            [/\b\d+ ?(s|sec|m|min|minutes?|seconds?) ago\b|just now/g, "just now"],
        ];
        const overwrite = (root: Node) => {
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) {
                if (node.nodeType !== Node.TEXT_NODE) continue;
                let text = node.nodeValue ?? "";
                if (slug) text = text.replaceAll(slug, "shop");
                for (const [found, value] of fixed) text = text.replace(found, value);
                if (text !== node.nodeValue) node.nodeValue = text;
            }
        };
        overwrite(document.body);
        // What a page fetches after its main content is written over as it arrives.
        new MutationObserver((changes) => {
            for (const change of changes) {
                if (change.type === "characterData") overwrite(change.target);
                else change.addedNodes.forEach(overwrite);
            }
        }).observe(document.body, { subtree: true, childList: true, characterData: true });
    }, shop?.slug);
}
