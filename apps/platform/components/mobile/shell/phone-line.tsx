import { FirstLine } from "@/components/layout/first-line";
import type { FirstPage } from "@/lib/boot/first-text";
import { cn } from "@/lib/utils";

const PHONE: FirstPage = "phone";

/**
 * Makes an element one entry of the phone pages' first text (lib/boot/first-phone.ts):
 * the PhoneLines in it are that entry's fields. The script marks an entry it has
 * filled with `data-filled`, which holds the entry's look; React never sets that mark.
 */
export const phoneRow = (name: string) => ({ "data-first": PHONE, "data-row": name, suppressHydrationWarning: true });

/** A quiet bar in the text's own height and colour, on any ground. */
const BAR = "empty:before:inline-block empty:before:h-[0.7em] empty:before:rounded-full empty:before:bg-current empty:before:opacity-10 empty:before:content-['']";

interface PhoneLineProps {
    field: string;
    className?: string;
    colour?: string;
    /** The width of the bar that stands here until the words are in, as a class name. Without one the line stays out of the way. */
    bar?: `empty:before:w-${string}`;
}

/** One line of a phone page's first text. What the answer leaves empty takes no room. */
export function PhoneLine({ field, bar, className, colour }: PhoneLineProps) {
    return <FirstLine as="span" dir="auto" field={field} colour={colour} className={cn("text-page-side", bar ? cn(BAR, bar, "in-data-filled:empty:hidden") : "empty:hidden", className)} />;
}
