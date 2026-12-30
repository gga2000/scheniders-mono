import { printHtmlDocument } from "@/lib/print-html";

/** The page's own rules for some faces, their files named in full: a printed frame has none of its own. */
function fontFaces(families: readonly string[]): string {
    const faces: string[] = [];
    for (const sheet of document.styleSheets) {
        // Only the app's own sheets can be read.
        if (sheet.href && !sheet.href.startsWith(location.origin)) continue;
        for (const rule of sheet.cssRules) {
            if (!(rule instanceof CSSFontFaceRule)) continue;
            const family = rule.style.getPropertyValue("font-family").replace(/["']/g, "");
            if (!families.includes(family)) continue;
            faces.push(rule.cssText.replace(/url\("?([^")]+)"?\)/g, (_, url: string) => `url("${new URL(url, sheet.href ?? location.href).href}")`));
        }
    }
    return faces.join("\n");
}

/** Prints a paper just as it stands on the screen. */
export function printPaper(paper: HTMLElement, css: string, title: string): void {
    const face = getComputedStyle(paper).getPropertyValue("--wsp-face");
    const families = face.split(",").map((name) => name.replace(/["']/g, "").trim());
    const page = document.implementation.createHTMLDocument(title);
    page.documentElement.lang = "ar";
    page.documentElement.dir = "rtl";
    const style = page.createElement("style");
    style.textContent = `${fontFaces(families)}\n@page{size:A5;margin:9mm}\nbody{margin:0}\n${css}\n.wsp{max-width:none;padding:0;--wsp-face:${face || "Tahoma"},Tahoma,Arial,sans-serif}.wsp-receipt{max-width:350px;margin:0 auto}`;
    page.head.append(style);
    page.body.append(page.importNode(paper, true));
    printHtmlDocument(`<!DOCTYPE html>${page.documentElement.outerHTML}`);
}
