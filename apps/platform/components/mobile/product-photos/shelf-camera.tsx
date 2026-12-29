"use client";

import { Barcode, Camera, Check, Flashlight, Images, List, Loader2, WandSparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useContinuousScanner } from "@/hooks/use-continuous-scanner";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { toast } from "@/hooks/use-toast";
import type { PhotoBackground } from "@/lib/product-photos/edits";
import { checkPhoto, type PhotoFlaw } from "@/lib/product-photos/photo-check";
import { keepCode } from "@/lib/product-photos/keep-code";
import type { PhotoQueue, WaitingPhoto } from "@/lib/product-photos/queue";
import { canTakeCode, codeKey, productForCode, type ShelfProduct } from "@/lib/product-photos/shelf";
import { photoFromCamera, photoFromFile } from "@/lib/product-photos/shrink";
import { playErrorBuzz, playScanBeep, primeOnFirstGesture } from "@/lib/returns/sounds";
import { cn } from "@/lib/utils";
import { BlobImg } from "./blob-img";
import { BottomSheet } from "./bottom-sheet";
import { FlawNote } from "./flaw-note";
import { PhotoPreviews } from "./photo-previews";
import { ProSheet } from "./pro-sheet";
import { ShelfList } from "./shelf-list";

/** Enough for a sharp square of 1,440 px on phones that have it. */
const PICTURE = { width: 2560, height: 1440 };
/** The box just finished is often still in view: its code is not read again until it has been away this long. */
const SAME_CODE_MS = 2500;

type HowFound = "code" | "savedCode" | "list";

interface ShelfCameraProps {
    products: readonly ShelfProduct[];
    /** Opened on one product from the list. */
    startWith: ShelfProduct | null;
    queue: PhotoQueue;
    waiting: readonly WaitingPhoto[];
    /** Null where professional photos are not offered. */
    edits: PhotoEdits | null;
    /** New photos not decided yet: they may take the free places first. */
    open: number;
    onCodeKept: (productId: string, code: string) => void;
    onClose: () => void;
}

/**
 * The shelf walk: scan the box, shoot it, next box. One camera stays open for
 * both, so there is no waiting between products. Photos are held while their
 * product is on screen (a tap takes one back) and go up once it is left.
 */
export function ShelfCamera({ products, startWith, queue, waiting, edits, open, onCodeKept, onClose }: ShelfCameraProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [product, setProduct] = useState<ShelfProduct | null>(startWith);
    const [found, setFound] = useState<HowFound>("list");
    const [unknownCode, setUnknownCode] = useState<string | null>(null);
    const [listOpen, setListOpen] = useState(false);
    const [keep, setKeep] = useState(true);
    const [taking, setTaking] = useState(false);
    const [improving, setImproving] = useState<string | null>(null);
    const [flawed, setFlawed] = useState<{ id: string; flaw: PhotoFlaw } | null>(null);
    const lastCode = useRef<{ key: string; at: number } | null>(null);
    const flash = useRef<HTMLDivElement>(null);
    const phoneCamera = useRef<HTMLInputElement>(null);
    const gallery = useRef<HTMLInputElement>(null);

    const picking = listOpen || unknownCode !== null;
    const held = waiting.filter((p) => p.held && p.productId === product?.id);
    /** The latest photo with nothing chosen for it, else the latest: its choice can be changed. */
    const latest = held.filter((p) => !p.pro).at(-1) ?? held.at(-1);
    const toImprove = held.find((p) => p.id === improving);

    useEffect(() => primeOnFirstGesture(), []);
    // Leaving the camera, by any way out, lets the last product's photos go.
    useEffect(() => () => void queue.release(), [queue]);

    const read = useCallback(
        (code: string) => {
            const key = codeKey(code);
            const now = Date.now();
            const same = lastCode.current?.key === key && now - lastCode.current.at < SAME_CODE_MS;
            if (same || product || picking) {
                // This product's own box, still in view: the wait starts over.
                if (same || (product && productForCode(products, code)?.id === product.id)) lastCode.current = { key, at: now };
                return;
            }
            lastCode.current = { key, at: now };
            const match = productForCode(products, code);
            if (match) {
                playScanBeep();
                navigator.vibrate?.(60);
                setFound("code");
                setProduct(match);
                return;
            }
            playErrorBuzz();
            navigator.vibrate?.([40, 40, 40]);
            setKeep(true);
            setUnknownCode(code.trim());
        },
        [product, picking, products],
    );

    const { videoRef, status, errorType, retry, torchSupported, torchOn, toggleTorch } = useContinuousScanner({ onScan: read, codes: "products", picture: PICTURE });

    const closeList = () => {
        setListOpen(false);
        setUnknownCode(null);
    };
    const choose = async (picked: ShelfProduct) => {
        const code = unknownCode;
        closeList();
        setFound("list");
        setProduct(picked);
        if (!code || !keep || !canTakeCode(picked)) return;
        try {
            await keepCode(picked.id, code);
            onCodeKept(picked.id, code);
            setFound("savedCode");
        } catch (error) {
            console.error("[product-photos] barcode not kept", error);
            toast.error(t("photos.unknown.notKept"));
        }
    };

    const add = async (make: () => Promise<Blob>[]) => {
        if (!product || taking) return;
        setTaking(true);
        setFlawed(null);
        try {
            const blobs = await Promise.all(make());
            const kept = await queue.add(product.id, blobs, { held: true }).catch((error: unknown) => {
                console.error("[product-photos] photo not kept", error);
                toast.error(t("photos.noRoom"));
                return [];
            });
            // Looked at while the camera goes on: it never makes him wait.
            for (const { id, blob } of kept) void checkPhoto(blob).then((flaw) => flaw && setFlawed({ id, flaw }));
        } catch (error) {
            console.error("[product-photos] photo not taken", error);
            toast.error(t("photos.camera.failed"));
        } finally {
            setTaking(false);
        }
    };
    const shoot = () => {
        const video = videoRef.current;
        if (!video) return;
        flash.current?.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 200, easing: "ease-out" });
        navigator.vibrate?.(20);
        void add(() => [photoFromCamera(video)]);
    };
    const addFiles = (input: HTMLInputElement) => {
        const files = Array.from(input.files ?? []);
        input.value = "";
        if (files.length > 0) void add(() => files.map(photoFromFile));
    };

    const next = () => {
        void queue.release();
        setProduct(null);
    };

    const wish = (id: string, background: PhotoBackground | null) => {
        setImproving(null);
        queue.wish(id, background).catch((error: unknown) => {
            console.error("[product-photos] wish not kept", error);
            toast.error(t("photos.noRoom"));
        });
    };

    const cameraProblem = status !== "error" ? null
        : errorType === "permission-denied" ? t("scanner.blockedHint")
        : errorType === "camera-in-use" ? t("scanner.inUseHint")
        : t("scanner.noCamera");
    const hint = found === "code" ? t("photos.camera.known") : found === "savedCode" ? t("photos.camera.savedCode") : t("photos.camera.now");
    const round = "grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/15 text-white active:bg-white/25";

    return (
        <div dir={dir} data-testid="shelf-camera" className="fixed inset-0 z-[60] flex flex-col bg-black text-white">
            <header className="flex items-center gap-3 px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]">
                <button type="button" onClick={onClose} aria-label={t("photos.camera.close")} className={round}>
                    <X className="h-5 w-5" aria-hidden />
                </button>
                <p className="min-w-0 flex-1 text-center text-lg font-bold">{t("photos.camera.walk")}</p>
                {torchSupported ? (
                    <button type="button" onClick={toggleTorch} aria-pressed={torchOn} aria-label={t("photos.camera.torch")} className={cn(round, torchOn && "bg-[#ffd29a] text-black")}>
                        <Flashlight className="h-5 w-5" aria-hidden />
                    </button>
                ) : <span className="w-12" />}
            </header>

            {product && (
                <div aria-live="polite" className="mx-4 mb-3 flex items-center gap-3 rounded-2xl bg-white p-2.5 text-[#1d1715]">
                    <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#f5efe4]">
                        {product.imageUrl ? <ThumbImg src={product.imageUrl} size={48} alt="" className="h-full w-full object-cover" /> : <Camera className="h-5 w-5" aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                        <b className="line-clamp-1 text-base leading-snug">{product.name}</b>
                        <span className="flex items-center gap-1.5 text-sm text-[#5f534c]">
                            {found !== "list" && <Check className="h-4 w-4 shrink-0 text-emerald-700" strokeWidth={3} aria-hidden />}
                            {hint}
                        </span>
                    </span>
                </div>
            )}

            <div className="relative min-h-0 flex-1 overflow-hidden [container-type:size]">
                <video ref={videoRef} autoPlay muted playsInline aria-hidden className="absolute inset-0 h-full w-full object-cover" />
                {/* What is inside the square is the photo; a barcode is read anywhere, the lower frame only says where to hold it. */}
                <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
                    <div className={cn("shadow-[0_0_0_100vmax_rgba(0,0,0,0.5)]", product ? "aspect-square w-[min(100cqw,100cqh)] ring-2 ring-white/80" : "h-36 w-[78%] max-w-sm rounded-3xl ring-[3px] ring-[#ffd29a]")} />
                </div>
                <div ref={flash} aria-hidden className="pointer-events-none absolute inset-0 bg-white opacity-0" />

                {flawed && held.some(({ id }) => id === flawed.id) && (
                    <div className="absolute inset-x-4 bottom-4 z-[1] mx-auto max-w-md animate-window-in">
                        <FlawNote flaw={flawed.flaw}>
                            <div className="grid grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        void queue.drop(flawed.id);
                                        setFlawed(null);
                                    }}
                                    className="min-h-12 rounded-2xl bg-[#1d1715] px-2 text-[15px] font-bold text-white"
                                >
                                    {t("photos.flaw.again")}
                                </button>
                                <button type="button" onClick={() => setFlawed(null)} className="min-h-12 rounded-2xl border border-[#1d1715]/30 px-2 text-[15px] font-bold">{t("photos.flaw.goOn")}</button>
                            </div>
                        </FlawNote>
                    </div>
                )}
                {status !== "active" && !cameraProblem && (
                    <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 bg-black text-base">
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                        {t("photos.camera.starting")}
                    </p>
                )}
                {cameraProblem && (
                    <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black px-8 text-center">
                        <p className="text-base leading-relaxed">{cameraProblem}</p>
                        <button type="button" onClick={retry} className="h-12 rounded-2xl bg-white/15 px-6 text-base font-bold">{t("photos.retry")}</button>
                    </div>
                )}
            </div>

            <footer className="space-y-3 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
                {product ? (
                    <>
                        {latest && (
                            <div className="flex items-center gap-2.5">
                                <PhotoPreviews photos={held} removeKey="photos.camera.remove" onRemove={(id) => void queue.drop(id)} className="flex min-w-0 flex-1 gap-2 overflow-x-auto scrollbar-hide *:w-16" />
                                {edits && (
                                    <button
                                        type="button"
                                        onClick={() => setImproving(latest.id)}
                                        className={cn("flex h-12 shrink-0 items-center gap-2 rounded-full px-4 text-base font-bold", latest.pro ? "bg-white/15 text-white" : "bg-[#ffd29a] text-[#1d1715]")}
                                    >
                                        {latest.pro ? <Check className="h-5 w-5" aria-hidden /> : <WandSparkles className="h-5 w-5" aria-hidden />}
                                        {t(latest.pro ? "photos.pro.marked" : "photos.pro.make")}
                                    </button>
                                )}
                            </div>
                        )}
                        <div className="flex items-center justify-between">
                            <button type="button" onClick={() => gallery.current?.click()} aria-label={t("photos.fromGallery")} className={round}>
                                <Images className="h-5 w-5" aria-hidden />
                            </button>
                            {cameraProblem ? (
                                <button type="button" onClick={() => phoneCamera.current?.click()} disabled={taking} className="flex h-14 items-center gap-2 rounded-2xl bg-white px-5 text-base font-bold text-[#1d1715] disabled:opacity-60">
                                    <Camera className="h-5 w-5" aria-hidden />
                                    {t("photos.camera.usePhone")}
                                </button>
                            ) : (
                                <button type="button" onClick={shoot} disabled={taking || status !== "active"} aria-label={t("photos.camera.shutter")} className="grid h-[76px] w-[76px] place-items-center rounded-full border-4 border-white active:scale-95 disabled:opacity-50">
                                    <span className="h-[58px] w-[58px] rounded-full bg-white" />
                                </button>
                            )}
                            <span className="w-12" />
                        </div>
                        <button type="button" onClick={next} className={cn("flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-lg font-bold active:scale-[0.99]", held.length > 0 ? "bg-[#d91f36]" : "bg-white/15")}>
                            <Barcode className="h-5 w-5" aria-hidden />
                            {t("photos.camera.next")}
                        </button>
                    </>
                ) : (
                    <>
                        <p className="text-center text-lg font-bold">{t("photos.camera.aim")}</p>
                        <div className="flex gap-3">
                            <button type="button" onClick={() => setListOpen(true)} className="flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-base font-bold text-[#1d1715] active:scale-[0.99]">
                                <List className="h-5 w-5 shrink-0" aria-hidden />
                                {t("photos.camera.pick")}
                            </button>
                            <button type="button" onClick={onClose} className="min-h-14 rounded-2xl bg-white/15 px-5 text-base font-bold active:bg-white/25">{t("photos.camera.done")}</button>
                        </div>
                    </>
                )}
            </footer>

            <input ref={phoneCamera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => addFiles(e.currentTarget)} />
            <input ref={gallery} type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.currentTarget)} />

            {picking && (
                <BottomSheet
                    tall
                    title={t(unknownCode ? "photos.unknown.title" : "photos.pick.title")}
                    intro={unknownCode && (
                        <p className="text-base leading-relaxed text-[var(--foreground-muted)]">
                            <bdi className="tabular-nums">{unknownCode}</bdi>
                            <br />
                            {t("photos.unknown.body")}
                        </p>
                    )}
                    closeLabel={t(unknownCode ? "photos.unknown.again" : "photos.back")}
                    onClose={closeList}
                >
                    {unknownCode && (
                        <label className="flex min-h-12 items-center gap-3 rounded-2xl bg-[var(--card-bg)] px-4 text-base font-medium">
                            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-5 w-5 accent-[#d91f36]" />
                            {t("photos.unknown.keep")}
                        </label>
                    )}
                    <ShelfList products={products} onPick={(p) => void choose(p)} />
                </BottomSheet>
            )}
            {edits && toImprove && (
                <ProSheet
                    title={t("photos.pro.make")}
                    picture={<BlobImg blob={toImprove.blob} className="h-full w-full object-cover" />}
                    offer={edits.offer}
                    open={toImprove.pro ? open - 1 : open}
                    chosen={toImprove.pro?.background}
                    onMake={(background) => wish(toImprove.id, background)}
                    onUnmark={toImprove.pro && (() => wish(toImprove.id, null))}
                    onClose={() => setImproving(null)}
                />
            )}
        </div>
    );
}
