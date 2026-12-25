import { CircleX, PackageCheck, Truck, Undo2, type LucideIcon } from "lucide-react";
import type { Outcome } from "@/lib/offers/offer-results";

/** One colour and one picture per way an order ends, everywhere on the page. */
export const OUTCOME_LOOK: Record<Outcome, { icon: LucideIcon; fill: string; ink: string; tint: string }> = {
    delivered: { icon: PackageCheck, fill: "bg-[#0E9F6E]", ink: "text-[#0B7D57] dark:text-[#34D399]", tint: "bg-[#0E9F6E]/10" },
    open: { icon: Truck, fill: "bg-[#E8A400]", ink: "text-[#7A5600] dark:text-[#FBBF24]", tint: "bg-[#E8A400]/[0.14]" },
    returned: { icon: Undo2, fill: "bg-[#E5243B]", ink: "text-[#C81E32] dark:text-[#F87171]", tint: "bg-[#E5243B]/[0.08]" },
    cancelled: { icon: CircleX, fill: "bg-[#B9B4AA] dark:bg-[#6B6B6B]", ink: "text-[#625D54] dark:text-[#B9B4AA]", tint: "bg-[#B9B4AA]/20" },
};
