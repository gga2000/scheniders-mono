/** Every window says what it is, wherever it comes from. One on its way out no longer counts. */
const WINDOW = "[role='dialog']:not([data-state='closed']), [role='alertdialog']:not([data-state='closed'])";

/** Where each window that is open now stands on the screen. */
export const openWindows = (): DOMRect[] => Array.from(document.querySelectorAll(WINDOW), (element) => element.getBoundingClientRect());
