import type { PhotoLook } from "@/lib/product-photos/looks";

/** What each look does, shown on one made-up bottle. They were made by the same AI, out of pro-photo-after.webp. */
export const lookPicture = (look: Exclude<PhotoLook, "words">): string => (look === "clean" ? "/assets/pro-photo-after.webp" : `/assets/looks/${look}.webp`);
