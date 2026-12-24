import { markMatches } from "@/lib/search-highlight";

/**
 * Text with the letters the search found marked. Colour only, no padding and no
 * heavier weight: either would break the joins between Arabic letters.
 */
export function Marked({ text, query }: { text: string; query: string }) {
    return markMatches(text, query).map((part, i) =>
        part.hit ? <mark key={i} className="bg-(--pastel-yellow) text-[#1E1E1E]">{part.text}</mark> : part.text,
    );
}
