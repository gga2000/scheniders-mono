import { cn } from "@/lib/utils";

/**
 * One line of the first text (lib/boot/first-text.ts) in a loading outline.
 * The head script writes the text before React is here, so the line is given to
 * React as content it does not own: it keeps what it finds. `dir="auto"` where
 * a long Arabic text may be cut, so it loses its end and not its first word.
 */
export function FirstLine({ field, className, dir }: { field: string; className: string; dir?: "auto" }) {
    return (
        <div
            data-line={field}
            dir={dir}
            className={cn("max-w-full truncate text-left", className)}
            suppressHydrationWarning
            dangerouslySetInnerHTML={{ __html: "" }}
        />
    );
}
