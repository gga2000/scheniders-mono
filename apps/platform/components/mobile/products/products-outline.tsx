"use client";

import { EyeOff, Package } from "lucide-react";
import { useRouter } from "next/navigation";
import { PhoneLine, phoneRow } from "@/components/mobile/shell/phone-line";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { FIRST_PHONE_PRODUCTS } from "@/lib/boot/first-text";
import { SHELF_PHOTO } from "@/lib/products/phone-shelf";
import { cn } from "@/lib/utils";
import { SHELF, ShelfEmpty, ShelfRowBody, ShelfTop } from "./shelf-parts";

/** The products before the page has them: grey rows, each turning into the product that will stand there (lib/boot/first-phone.ts). */
export function ShelfOutline() {
    const { t } = useLanguage();
    const router = useRouter();
    return (
        <div {...phoneRow("list")} aria-busy="true" data-testid="phone-products-loading" className="group/list">
            <ul className={cn(SHELF.list, "group-data-[filled=none]/list:hidden")}>
                {Array.from({ length: FIRST_PHONE_PRODUCTS }, (_, index) => (
                    // Once the list is known, a row it does not reach takes no room.
                    <li key={index} {...phoneRow(`product-${index}`)} className={cn(SHELF.row, index > 0 && SHELF.line, "group/line group-data-filled/list:not-data-filled:hidden")}>
                        {/* A plain link: it opens the product before the page itself is awake. */}
                        <a data-line="href" data-into="href" suppressHydrationWarning className={SHELF.opens}>
                            <ShelfRowBody
                                photo={(
                                    <>
                                        <Package className="h-6 w-6 not-group-data-filled/line:hidden" aria-hidden="true" />
                                        {/* eslint-disable-next-line @next/next/no-img-element -- filled before React is here, with the srcset the row asks for */}
                                        <img data-line="photo" data-into="srcset" sizes={SHELF_PHOTO.sizes} alt="" suppressHydrationWarning className="absolute inset-0 hidden h-full w-full bg-(--card-bg) object-cover [&[srcset]]:block" />
                                    </>
                                )}
                                name={<PhoneLine field="name" bar="empty:before:w-36" className={SHELF.name} />}
                                price={<PhoneLine field="price" bar="empty:before:w-20" className={SHELF.price} />}
                                hidden={<EyeOff className="hidden h-4 w-4 group-data-[filled=hidden]/line:block" aria-label={t("products.hiddenInStore")} />}
                            />
                        </a>
                        <span data-colour="stockColour" suppressHydrationWarning className={cn(SHELF.stock, "not-group-data-filled/line:bg-foreground/[0.06]")}>
                            <PhoneLine field="stock" className={SHELF.count} />
                            <PhoneLine field="stockLabel" className={SHELF.stockLabel} />
                        </span>
                    </li>
                ))}
            </ul>
            <div className="hidden group-data-[filled=none]/list:block"><ShelfEmpty onAdd={() => router.push("/products/new")} /></div>
        </div>
    );
}

const nothing = () => {};

/** The phone's Products tab while its code is on the way. */
export function ProductsOutline() {
    return (
        <div dir={useTextDir()} className={SHELF.page}>
            <ShelfTop opening mayEdit query="" onQuery={nothing} filter="all" onFilter={nothing} counts={null} />
            <ShelfOutline />
        </div>
    );
}
