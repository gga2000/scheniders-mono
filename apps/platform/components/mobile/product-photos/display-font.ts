import { balooArabic } from "@/app/fonts/baloo";
import { cn } from "@/lib/utils";

/** Fermi's display face for the few big words and numbers of the photo pages. */
export const DISPLAY = cn(balooArabic.variable, "font-[family-name:var(--font-fermi-display),var(--font-geist-sans)] font-extrabold");
