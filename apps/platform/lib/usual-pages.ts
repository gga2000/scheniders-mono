/*
 * The pages this device opened last. Staff live in three or four pages, so the
 * menu gets only those ready ahead of a click. Fetching all fifteen on every
 * page load was more requests than the page's own data.
 */

const KEY = "usualPages";
/** The page being looked at and the four before it. */
const KEPT = 5;

/** The page a menu address opens, without its query. */
const pageOf = (href: string) => href.split(/[?#]/, 1)[0];

function read(): string[] {
    try {
        const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
        return Array.isArray(saved) ? saved.filter((page): page is string => typeof page === "string") : [];
    } catch {
        // Storage closed or unreadable: nothing is known, so nothing is fetched ahead.
        return [];
    }
}

/** Notes a page as opened. One thing's own page (a customer, an order) is not in the menu and its address is private: those hold a number and are left out. */
export function noteOpened(pathname: string): void {
    if (/\d/.test(pathname)) return;
    const pages = [pathname, ...read().filter((page) => page !== pathname)].slice(0, KEPT);
    try {
        localStorage.setItem(KEY, JSON.stringify(pages));
    } catch {
        // Storage full or closed: links still fetch when pointed at.
    }
}

/** Whether a page is worth having ready: opened on this device lately, and not the one already open. */
export function worthFetchingAhead(href: string, openPath: string): boolean {
    const page = pageOf(href);
    return page !== openPath && read().includes(page);
}
