import { ImageIcon, Package, ReceiptText, Store, Truck, Type } from "lucide-react";
import type { KeptThing } from "./kept-list";

type T = (key: string) => string;

/** What of a shop no look touches, and what of it moves into every look. */
export const keptThings = (t: T): KeptThing[] => [
    { icon: Package, text: t("looks.stays.products") },
    { icon: ReceiptText, text: t("looks.stays.orders") },
    { icon: Store, text: t("looks.stays.name") },
    { icon: Type, text: t("looks.stays.words") },
    { icon: Truck, text: t("looks.stays.delivery") },
];

export const doneThings = (t: T): KeptThing[] => [
    { icon: Package, text: t("looks.done.products") },
    { icon: ImageIcon, text: t("looks.done.kept") },
];
