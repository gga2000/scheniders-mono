import { formatCount } from "@/lib/utils";

/** Dinars or pieces inside a sentence: the digits keep their order in both languages. */
export function Amount({ value, sign = false, className }: { value: number; sign?: boolean; className?: string }) {
    const before = !sign || value === 0 ? "" : value > 0 ? "+ " : "− ";
    return <bdi dir="ltr" className={className}>{before}{formatCount(sign ? Math.abs(value) : value)}</bdi>;
}
