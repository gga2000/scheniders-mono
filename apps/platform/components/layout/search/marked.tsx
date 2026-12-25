import { markMatches } from "@/lib/search-highlight";

/**
 * Text with the letters the search found in colour: red on a light row, gold on
 * the picked one. Colour only, no padding and no heavier weight: either would
 * break the joins between Arabic letters.
 */
export function Marked({ text, query }: { text: string; query: string }) {
    return markMatches(text, query).map((part, i) =>
        part.hit ? <mark key={i} className="bg-transparent text-[#c9252f] group-aria-selected/row:text-[#ffd29a] dark:text-[#ffd29a] dark:group-aria-selected/row:text-[#c9252f]">{part.text}</mark> : part.text,
    );
}
