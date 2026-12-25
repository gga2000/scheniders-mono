import { getImageProps } from "next/image";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { PriceListEntry } from "@scheniders/shared";
import { PriceListPicture, type PriceListSheet } from "@scheniders/sections/price-list";
import { isOptimizableImage } from "@scheniders/ui/optimizable-image";

// The price list as files a merchant can send: each picture is drawn off
// screen at its real size, 1080 x 1350, and read back by the browser.

const WIDTH = 1080;
const HEIGHT = 1350;
/** The widest a photo is drawn at, half of it: next/image serves twice what it is asked for. */
const PHOTO = 540;

/** A photo sized for the picture: uploads are megabytes each, and a picture holds eight. */
export const pictureSrc = (src: string): string =>
    isOptimizableImage(src) ? getImageProps({ src, alt: "", width: PHOTO, height: PHOTO }).props.src : src;

/** A copy the browser may read back, or null when the photo can't be had: its letter stands in then. */
async function localCopy(src: string, made: string[]): Promise<string | null> {
    try {
        const response = await fetch(pictureSrc(src));
        if (!response.ok) return null;
        const url = URL.createObjectURL(await response.blob());
        made.push(url);
        return url;
    } catch (error) {
        // fetch rejects with TypeError when the host refuses to share the file, or is gone.
        if (error instanceof TypeError) return null;
        throw error;
    }
}

export interface PicturesToMake {
    sheet: Omit<PriceListSheet, "entries">;
    pages: readonly (readonly PriceListEntry[])[];
    /** The link's QR code, as an SVG. */
    qr: string;
    type: "image/jpeg" | "image/png";
}

export async function makePriceListPictures({ sheet, pages, qr, type }: PicturesToMake): Promise<Blob[]> {
    const { domToBlob } = await import("modern-screenshot");
    const made: string[] = [];
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;top:0;left:-20000px";
    host.setAttribute("aria-hidden", "true");
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
        const sources = [...new Set([sheet.shop.logo, ...pages.flat().map((entry) => entry.image)])].flatMap((src) => src ?? []);
        const copies = new Map(await Promise.all(sources.map(async (src) => [src, await localCopy(src, made)] as const)));
        const copyOf = (src: string | null) => (src ? (copies.get(src) ?? null) : null);
        const shop = { ...sheet.shop, logo: copyOf(sheet.shop.logo) };

        const blobs: Blob[] = [];
        for (const page of pages) {
            flushSync(() =>
                root.render(<PriceListPicture {...sheet} shop={shop} entries={page.map((entry) => ({ ...entry, image: copyOf(entry.image) }))} qr={qr} />),
            );
            const picture = host.firstElementChild;
            if (!(picture instanceof HTMLElement)) throw new Error("price_list_picture_not_drawn");
            await Promise.all([document.fonts.ready, ...[...picture.querySelectorAll("img")].map((img) => img.decode())]);
            blobs.push(await domToBlob(picture, { type, quality: 0.92, width: WIDTH, height: HEIGHT, scale: 1 }));
        }
        return blobs;
    } finally {
        root.unmount();
        host.remove();
        made.forEach((url) => URL.revokeObjectURL(url));
    }
}
