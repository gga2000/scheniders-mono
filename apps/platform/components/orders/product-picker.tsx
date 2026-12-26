"use client";

import { PhoneProductPicker } from "@/components/mobile/orders/product-picker/phone-product-picker";
import { useIsMobile } from "@/hooks/use-mobile";
import { ProductPickerWindow } from "./product-picker-window";
import { useProductPicker, type ProductPickerProps } from "./use-product-picker";

/** Picks products for an order: a window on a computer, a sheet on a phone. What is picked so far lives here, so it survives a turned tablet. */
export function ProductPicker(props: ProductPickerProps) {
    const isMobile = useIsMobile();
    const picker = useProductPicker(props);
    return isMobile ? <PhoneProductPicker open={props.open} picker={picker} /> : <ProductPickerWindow open={props.open} picker={picker} />;
}
