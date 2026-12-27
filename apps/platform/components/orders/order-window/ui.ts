/**
 * Shared looks of the order window (the wide details window on the orders page).
 * One rule runs through it: a border means "you can press this"; plain text or
 * a tinted pill without a border is information.
 */

/**
 * The window's own colours, set on its root: field/chip outline, the soft strip
 * tone, the body the cards sit on, the tint of a card's closing row and the
 * picked chip (ink on light; the dark theme's own "selected" look on dark).
 * Dark gets its own values here, so the window does not lean on the dark
 * sheet's class-name rules. Shared by the order window and the New order window.
 */
export const OW_WINDOW_VARS = [
    "[--ow-top:clamp(12px,4.4dvh,40px)] [--ow-line:#CFCAC4] [--ow-soft:var(--background-soft)] dark:[--ow-line:#4a4842] dark:[--ow-soft:#242320]",
    "[--ow-body:#F7F4EF] [--ow-tint:#FBFAF7] dark:[--ow-body:#131211] dark:[--ow-tint:#211F1D]",
    "[--ow-on:#1E1E1E] [--ow-on-text:#FFFFFF] [--ow-on-line:#1E1E1E]",
    "dark:[--ow-on:color-mix(in_srgb,var(--primary)_12%,transparent)] dark:[--ow-on-text:var(--primary)] dark:[--ow-on-line:color-mix(in_srgb,var(--primary)_40%,transparent)]",
].join(" ");

/**
 * Where the window hangs: centred with auto margins, never a transform (a
 * transform would trap a position: fixed dialog opened inside it), 40 px from
 * the top so it only grows downward.
 */
export const OW_WINDOW_FRAME =
    "inset-x-0 top-[var(--ow-top)] mx-auto w-[min(1160px,calc(100vw-32px))] max-h-[calc(100dvh-var(--ow-top)-16px)] rounded-[24px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.5)]";

/** The warm dim behind the window, with no blur: the list stays readable behind it. */
export const OW_OVERLAY = "bg-[rgba(24,22,18,0.46)] backdrop-blur-none md:backdrop-blur-none";

/** A white card on the window's soft body: products, the customer rail, a note. */
export const OW_CARD = "rounded-[18px] border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_1px_2px_rgba(60,50,30,0.04)]";

/**
 * The picked one of a set of plain choices (a discount chip, a source, «عادي»).
 * Its own colours, set on the window: ink on light, the dark theme's "selected"
 * tint on dark. The hairline is an inset shadow, as the dark theme draws it.
 */
export const OW_ON =
    "border-transparent bg-[var(--ow-on)] text-[var(--ow-on-text)] shadow-[inset_0_0_0_1px_var(--ow-on-line)] hover:bg-[var(--ow-on)]";

/** A labelled button. */
export const OW_BTN =
    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 text-[13px] font-semibold text-foreground transition-colors hover:bg-[var(--background)] disabled:cursor-not-allowed disabled:opacity-50";

/** A square icon button; always give it an aria-label and a title. */
export const OW_ICON_BTN =
    "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground transition-colors hover:bg-[var(--background)] disabled:cursor-not-allowed disabled:opacity-40";

/** A small action inside a row (schedule for tomorrow, block, swap numbers). On a phone it is as tall as a thumb. */
export const OW_CHIP_BTN =
    "inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[var(--ow-line)] bg-[var(--card-bg)] px-2.5 text-xs font-semibold text-foreground transition-colors hover:bg-[var(--background)] disabled:cursor-not-allowed disabled:opacity-50 max-md:h-11 max-md:gap-1.5 max-md:rounded-[14px] max-md:px-3.5 max-md:text-[15px]";

/**
 * A text input or select in edit mode. Inside a part with a field tone
 * (FIELD_TONE) it takes that part's soft colour; elsewhere it stays white.
 * On a phone its text is 16 px, so iOS does not zoom into it.
 */
export const OW_FIELD =
    "h-9 w-full rounded-xl border border-[var(--ow-field-line,var(--ow-line))] bg-[var(--ow-field-bg,var(--card-bg))] px-3 text-sm font-medium text-foreground transition-[background-color,box-shadow] focus:bg-[var(--card-bg)] focus:outline-none focus:ring-2 focus:ring-[var(--ow-field-ring,var(--card-border))] max-md:h-[52px] max-md:rounded-[16px] max-md:px-4 max-md:text-[16px]";

/**
 * Ref for a block that opens below the fold of a scrolling column («تفاصيل
 * أكثر»): brings it into view as it appears. Declared once, so React calls it
 * when the block mounts and not on every render.
 */
export const revealOnOpen = (element: HTMLElement | null) => {
    element?.scrollIntoView({ block: "nearest", behavior: "smooth" });
};

/** The caption above a field. */
export const OW_LABEL = "mb-1 flex min-h-5 items-center gap-1.5 text-xs font-medium text-muted max-md:mb-1.5 max-md:text-[14px]";
