"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { priceListPictures } from "@scheniders/shared";
import { PriceListPicture, type PriceListSheet } from "@scheniders/sections/price-list";
import { useElementSize } from "@scheniders/ui/use-element-size";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { pictureSrc } from "@/lib/price-list-pictures";
import { PhonePage } from "./phone-page";
import { Scaled } from "./scaled";

const PHONE = { width: 390, height: 800 };
/** The phone's own edge, at its real size. */
const EDGE = 10;
const PICTURE = { width: 1080, height: 1350 };
const GAP = 32;
/** The line under each of them, and the space above it. */
const CAPTION = 32;
const CAPTION_GAP = 12;
const TALL = PHONE.height + EDGE * 2;
/** The picture as tall as the phone beside it. */
const PICTURE_SCALE = TALL / PICTURE.height;
const WIDE = PHONE.width + EDGE * 2 + PICTURE.width * PICTURE_SCALE;

const ROUND = "grid h-8 w-8 place-items-center rounded-full bg-[var(--card-bg)] text-foreground transition-opacity hover:opacity-80 disabled:opacity-35";

interface PreviewStageProps {
    sheet: PriceListSheet;
    qr: string;
    onCopyPicture: (page: number) => void;
}

/** The link as a phone opens it, and the picture beside it, as large as they fit. */
export function PreviewStage({ sheet, qr, onCopyPicture }: PreviewStageProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [stage, size] = useElementSize<HTMLDivElement>();
    const [asked, setAsked] = useState(0);
    const pages = priceListPictures(sheet.entries);
    const page = Math.min(asked, Math.max(0, pages.length - 1));
    const shown = pages[page];
    const scale = Math.max(0, Math.min((size.width - GAP) / WIDE, (size.height - CAPTION - CAPTION_GAP) / TALL, 1));
    const photo = (src: string | null) => src && pictureSrc(src);

    return (
        <div ref={stage} className="relative min-h-0 flex-1">
                {scale > 0 && (
                    <div className="absolute inset-0 flex items-start justify-center" style={{ gap: GAP }}>
                        <Figure caption={<span dir={dir}>{t("priceList.phone")}</span>}>
                            <div className="bg-[#1e1a16]" style={{ padding: EDGE * scale, borderRadius: 52 * scale }}>
                                <div className="overflow-hidden" style={{ borderRadius: 42 * scale }}>
                                    <Scaled width={PHONE.width} height={PHONE.height} scale={scale}>
                                        <div tabIndex={-1} className="h-full overflow-y-auto overflow-x-hidden [scrollbar-width:none]" data-price-list-phone="">
                                            <PhonePage {...sheet} />
                                        </div>
                                    </Scaled>
                                </div>
                            </div>
                        </Figure>
                        {shown && (
                            <Figure
                                caption={
                                    <>
                                        {pages.length > 1 && (
                                            <span className="flex items-center gap-2">
                                                <button type="button" className={ROUND} disabled={page === 0} onClick={() => setAsked(page - 1)} aria-label={t("priceList.previousPicture")}>
                                                    <ChevronLeft className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                                                </button>
                                                <span dir={dir} className="tabular-nums">{t("priceList.pictureOf", { page: page + 1, all: pages.length })}</span>
                                                <button type="button" className={ROUND} disabled={page === pages.length - 1} onClick={() => setAsked(page + 1)} aria-label={t("priceList.nextPicture")}>
                                                    <ChevronRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                                                </button>
                                            </span>
                                        )}
                                        <button type="button" onClick={() => onCopyPicture(page)} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--card-bg)] px-3.5 font-semibold text-foreground transition-opacity hover:opacity-80">
                                            <Copy className="h-3.5 w-3.5" aria-hidden />
                                            {t("priceList.copyPicture")}
                                        </button>
                                    </>
                                }
                            >
                                <div className="overflow-hidden rounded-xl" data-price-list-picture="">
                                    <Scaled width={PICTURE.width} height={PICTURE.height} scale={scale * PICTURE_SCALE}>
                                        <PriceListPicture
                                            {...sheet}
                                            shop={{ ...sheet.shop, logo: photo(sheet.shop.logo) }}
                                            entries={shown.map((entry) => ({ ...entry, image: photo(entry.image) }))}
                                            qr={qr}
                                        />
                                    </Scaled>
                                </div>
                            </Figure>
                        )}
                    </div>
                )}
        </div>
    );
}

function Figure({ caption, children }: { caption: ReactNode; children: ReactNode }) {
    return (
        <figure className="flex flex-col items-center" style={{ gap: CAPTION_GAP }}>
            {children}
            <figcaption className="flex items-center justify-center gap-3 text-[13px] text-muted" style={{ height: CAPTION }}>{caption}</figcaption>
        </figure>
    );
}
