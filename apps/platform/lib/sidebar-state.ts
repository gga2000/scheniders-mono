/** The desktop sidebar's collapsed preference in localStorage (hooks/use-sidebar-collapsed.ts). */
export const SIDEBAR_STORAGE_KEY = "sidebarCollapsed";

/** On <html> while the page loads for someone who keeps the sidebar open. Styled with `in-data-menu-open:`. */
export const MENU_OPEN_ATTRIBUTE = "data-menu-open";

/**
 * The head script that marks <html> before the first paint when the saved
 * sidebar is open, so the sidebar's outline (components/layout/sidebar-loading.tsx)
 * has the right width and the page beside it does not move when it wakes.
 */
export const SIDEBAR_SCRIPT = `(function () {
  try { if (localStorage.getItem(${JSON.stringify(SIDEBAR_STORAGE_KEY)}) === "false") document.documentElement.setAttribute(${JSON.stringify(MENU_OPEN_ATTRIBUTE)}, ""); } catch (e) { /* storage blocked: the sidebar opens folded too */ }
})();`;
