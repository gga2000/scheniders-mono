"use client";

import { ArrowLeft, ArrowRight, Images, ScanBarcode } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import type { PhotoQueue, WaitingPhoto } from "@/lib/product-photos/queue";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { PackCard } from "./pack-card";
import { PhoneInvite } from "./phone-invite";
import { PhotoDrop } from "./photo-drop";
import { ProCard } from "./pro-card";
import { ProStayed } from "./pro-stayed";
import { SetCard } from "./set-card";
import { SetFooter } from "./set-footer";
import { ShelfList } from "./shelf-list";
import { WaitingLine } from "./waiting-line";

interface PhotosHomeProps {
    products: readonly ShelfProduct[];
    queue: PhotoQueue;
    waiting: readonly WaitingPhoto[];
    /** Null where professional photos are not offered. */
    edits: PhotoEdits | null;
    onWalk: () => void;
    onShoot: (product: ShelfProduct) => void;
    /** Photos already on the device, for this product when it was chosen first. */
    onFiles: (files: File[], productId?: string) => void;
    /** On a computer the photos on it come first, and the phone is offered for taking new ones. */
    computer: boolean;
    /** Photos are being dragged over the page. */
    over: boolean;
    onPro: () => void;
    onCompare: () => void;
    /** Photo sets: a product's own when it is given, else the choice of one. */
    onSet: (productId?: string) => void;
}

/** What is left to shoot, and the two ways to do it: walk the shelf, or use photos already on the device. */
export function PhotosHome({ products, queue, waiting, edits, onWalk, onShoot, onFiles, computer, over, onPro, onCompare, onSet }: PhotosHomeProps) {
    const { t } = useLanguage();
    const picker = useRef<HTMLInputElement>(null);
    const pickFor = useRef<string | undefined>(undefined);
    const left = products.filter((p) => p.photos === 0).length;
    const done = products.length - left;
    const onTheirWay = waiting.filter((photo) => !photo.pro?.landed);
    const asking = waiting.filter((photo) => photo.pro?.landed && !photo.pro.refused).length;

    const canMake = products.some((product) => product.imageUrl);

    /** A product's row on a computer: its photos are picked first, then it is already chosen. */
    const choose = (productId?: string) => {
        pickFor.current = productId;
        picker.current?.click();
    };

    const progress = (
        <section className="rounded-[28px] bg-[#d91f36] p-5 text-white">
            {left > 0 ? (
                <p className="flex items-end gap-3">
                    <span className={cn(DISPLAY, "text-[72px] leading-[0.85] tabular-nums")}>{left}</span>
                    <span className={cn(DISPLAY, "pb-0.5 text-2xl font-bold leading-tight")}>{t("photos.left", { count: left })}</span>
                </p>
            ) : (
                <p className={cn(DISPLAY, "text-[32px] leading-tight")}>{t("photos.allDone")}</p>
            )}
            <div className="mt-5 h-2.5 overflow-hidden rounded-full bg-[#1d1715]/35" aria-hidden>
                <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${(done / products.length) * 100}%` }} />
            </div>
            <p className="mt-2.5 text-base font-medium tabular-nums">{t("photos.progress", { done, total: products.length })}</p>
        </section>
    );
    const sending = (
        <>
            <WaitingLine queue={queue} waiting={onTheirWay} />
            <ProStayed queue={queue} waiting={waiting} />
        </>
    );
    const professional = edits && canMake && (
        <>
            <ProCard edits={edits} asking={asking} onPick={onPro} onCompare={onCompare} />
            <SetCard sets={edits.sets} onOpen={onSet} />
            <PackCard edits={edits} />
        </>
    );
    const input = (
        <input
            ref={picker}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
                onFiles(Array.from(e.currentTarget.files ?? []), pickFor.current);
                e.currentTarget.value = "";
            }}
        />
    );

    if (products.length === 0) {
        return (
            <HomeFrame>
                <div className="space-y-4 rounded-3xl bg-[var(--card-bg)] p-6 text-center">
                    <p className="text-base leading-relaxed text-foreground">{t("photos.noProducts")}</p>
                    <QuietLink href="/products/new" className="inline-flex h-12 items-center rounded-2xl bg-foreground px-6 text-base font-bold text-background">{t("photos.addProduct")}</QuietLink>
                </div>
            </HomeFrame>
        );
    }
    if (computer) {
        return (
            <HomeFrame wide>
                <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
                    <PhotoDrop over={over} onChoose={() => choose()} />
                    <PhoneInvite onCamera={onWalk} />
                </div>
                {sending}
                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
                    <ShelfList files products={products} onPick={({ id }) => choose(id)} />
                    <div className="space-y-5 max-lg:order-first">
                        {progress}
                        {professional}
                    </div>
                </div>
                {input}
            </HomeFrame>
        );
    }
    return (
        <HomeFrame>
            {progress}
            {sending}
            {professional}
            <ShelfList products={products} onPick={onShoot} />
            <SetFooter>
                <div className="flex gap-2">
                    <button type="button" onClick={onWalk} className="flex h-14 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-foreground px-3 text-base font-bold text-background active:scale-[0.99]">
                        <ScanBarcode className="h-6 w-6" aria-hidden />
                        {t("photos.startWalk")}
                    </button>
                    <button type="button" onClick={() => choose()} className="flex h-14 shrink-0 items-center justify-center gap-2 rounded-2xl border border-foreground/20 px-4 text-base font-bold text-foreground active:bg-foreground/5">
                        <Images className="h-5 w-5" aria-hidden />
                        {t("photos.fromGallery")}
                    </button>
                </div>
            </SetFooter>
            {input}
        </HomeFrame>
    );
}

function HomeFrame({ wide = false, children }: { wide?: boolean; children: ReactNode }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const Back = language === "ar" ? ArrowRight : ArrowLeft;
    return (
        <div dir={dir} data-testid="photos-home" className={cn("mx-auto space-y-5 px-4 pt-3", wide ? "max-w-6xl pb-10" : "min-h-dvh max-w-xl pb-32 md:min-h-0 md:pb-6")}>
            <header className="flex items-center gap-2">
                <QuietLink href="/products" aria-label={t("photos.back")} className="-ms-2 grid h-12 w-12 shrink-0 place-items-center rounded-full text-foreground active:bg-foreground/5">
                    <Back className="h-6 w-6" aria-hidden />
                </QuietLink>
                <h1 className="text-2xl font-bold text-foreground">{t("photos.title")}</h1>
            </header>
            {children}
        </div>
    );
}
