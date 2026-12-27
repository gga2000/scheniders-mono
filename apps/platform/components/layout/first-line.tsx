import { cn } from "@/lib/utils";

interface FirstLineProps {
    field: string;
    className: string;
    dir?: "auto";
    /** The field that brings this line's colours, as class names. */
    colour?: string;
    as?: "div" | "span";
}

/**
 * One line of the first text (lib/boot/first-text.ts) in a loading outline.
 * The head script writes the text before React is here, so the line is given to
 * React as content it does not own: it keeps what it finds. `dir="auto"` where
 * a long Arabic text may be cut, so it loses its end and not its first word.
 */
export function FirstLine({ field, className, dir, colour, as: Line = "div" }: FirstLineProps) {
    return (
        <Line
            data-line={field}
            data-colour={colour}
            dir={dir}
            className={cn("max-w-full truncate text-left", className)}
            suppressHydrationWarning
            dangerouslySetInnerHTML={{ __html: "" }}
        />
    );
}
