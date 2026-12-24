// Focus behaviour of a window that covers the page, for windows that are not
// built on Radix (browser only; no React, so the store can use it too).
// The shared Radix windows in packages/ui only use `returnFocus`.

const FOCUSABLE =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, iframe, [contenteditable="true"], [tabindex]:not([tabindex="-1"])';

/** What inside `root` the Tab key can reach right now, in page order. */
export function focusableIn(root: HTMLElement): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) =>
            el.tabIndex >= 0 &&
            !el.matches(":disabled") &&
            !el.closest("[inert]") &&
            // Older browsers and jsdom lack checkVisibility: count the element in.
            (el.checkVisibility?.({ visibilityProperty: true }) ?? true),
    );
}

const TYPED_INPUTS = new Set(["text", "search", "tel", "email", "number", "password", "url"]);

/** Focusing this element makes a phone bring up its keyboard. */
function opensKeyboard(el: HTMLElement): boolean {
    if (!window.matchMedia?.("(pointer: coarse)").matches) return false;
    return (
        el instanceof HTMLTextAreaElement ||
        el.isContentEditable ||
        (el instanceof HTMLInputElement && TYPED_INPUTS.has(el.type))
    );
}

/**
 * Where focus goes back to after a window closes: the element that opened it.
 * A menu item is gone by then, so its menu's own button stands in for it.
 */
export function currentOpener(): HTMLElement | null {
    if (typeof document === "undefined") return null;
    const el = document.activeElement;
    if (!(el instanceof HTMLElement) || el === document.body) return null;
    const menuButtonId = el.closest('[role="menu"]')?.getAttribute("aria-labelledby");
    return (menuButtonId ? document.getElementById(menuButtonId) : null) ?? el;
}

/**
 * Gives focus back to what opened a window. Does nothing when focus already
 * sits somewhere else on the page (another window took over), or when it would
 * pop up a phone's keyboard.
 */
export function returnFocus(opener: HTMLElement | null, closing?: HTMLElement | null): void {
    const active = document.activeElement;
    const lost = !active || active === document.body || closing?.contains(active);
    if (!lost || !opener?.isConnected || opensKeyboard(opener)) return;
    opener.focus({ preventScroll: true });
}

/** Open windows, the one on top last: only that one answers the keyboard. */
const openWindows: HTMLElement[] = [];

/**
 * Keeps focus inside `root` until the returned function runs, which gives focus
 * back to `opener`. The window itself takes the first focus (a screen reader
 * then says its name), unless a field inside already has it: focusing a field
 * would open the keyboard on a phone.
 */
export function trapFocus(
    root: HTMLElement,
    { opener, onEscape }: { opener: HTMLElement | null; onEscape?: () => void },
): () => void {
    openWindows.push(root);
    if (!root.contains(document.activeElement)) {
        if (!root.hasAttribute("tabindex")) {
            root.tabIndex = -1;
            root.dataset.modalFocus = "";
            root.style.outline = "none";
        }
        root.focus({ preventScroll: true });
    }

    const onKeyDown = (e: KeyboardEvent) => {
        if (e.defaultPrevented || openWindows.at(-1) !== root) return;
        const active = document.activeElement;
        const inside = root.contains(active);
        // Focus in another layer (a date picker, a Radix window on top) is that layer's.
        if (!inside && active && active !== document.body) return;
        if (e.key === "Escape" && onEscape) {
            e.preventDefault();
            onEscape();
            return;
        }
        if (e.key !== "Tab") return;
        const items = focusableIn(root);
        if (items.length === 0) {
            e.preventDefault();
            return;
        }
        const first = items[0];
        const last = items[items.length - 1];
        const leaving = !inside || active === root || active === (e.shiftKey ? first : last);
        if (!leaving) return;
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
        document.removeEventListener("keydown", onKeyDown);
        const at = openWindows.lastIndexOf(root);
        if (at >= 0) openWindows.splice(at, 1);
        returnFocus(opener, root);
    };
}
