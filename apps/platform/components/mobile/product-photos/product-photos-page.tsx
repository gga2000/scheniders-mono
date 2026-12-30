"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useDroppedPhotos } from "@/hooks/use-dropped-photos";
import { useComputer } from "@/hooks/use-phone-screen";
import { usePermission } from "@/hooks/use-permission";
import { usePhotoEdits, type PhotoEdits } from "@/hooks/use-photo-edits";
import { useOfferPhotos } from "@/hooks/use-offer-photos";
import { usePhotoResults } from "@/hooks/use-photo-results";
import { photoShelfKey, usePhotoShelf } from "@/hooks/use-photo-shelf";
import { useProductPhotoQueue } from "@/hooks/use-product-photo-queue";
import { toast } from "@/hooks/use-toast";
import { PERMISSIONS } from "@/lib/permissions";
import { nextToChoose, openedAs, toChoose, type ToChoose } from "@/lib/product-photos/next-steps";
import { offerProducts } from "@/lib/product-photos/offers";
import { seasonNow } from "@/lib/product-photos/seasons";
import { checkPhoto } from "@/lib/product-photos/photo-check";
import { takeSharedPhotos } from "@/lib/product-photos/shared-files";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { photoFromFile } from "@/lib/product-photos/shrink";
import { ComparePhotos } from "./compare-photos";
import { GalleryPhotos } from "./gallery-photos";
import { MakePage } from "./make-page";
import { OfferPickPage } from "./offer-pick-page";
import { OfferReadyPage } from "./offer-ready-page";
import type { PreviewPhoto } from "./photo-previews";
import { PhotosHome, WallSkeleton } from "./photos-home";
import { PhotoSetPage } from "./photo-set-page";
import { NOTHING_CHOSEN, ProPhotos, type ManyDraft } from "./pro-photos";
import { ReviewPhotos } from "./review-photos";
import { ShelfCamera } from "./shelf-camera";
import { ShopLookPage } from "./shop-look-page";
import { SoldPage } from "./sold-page";

const PAGE = "/products/photos";

/**
 * `make` asks for new photos of a product, `pro` and `season` of many, `look` chooses the shop's own look;
 * `compare` and `set` choose from the new ones, `review` for many products at once;
 * `offer` puts two or three products in one picture, and `sold` tells how a product's new photo sells.
 */
type Step = "camera" | "add" | "pro" | "season" | "look" | "make" | "compare" | "set" | "review" | "offer" | "sold";
/** Steps that scroll as the page itself: they start at the top, and so does the home after them. */
const TALL: ReadonlySet<string | null> = new Set(["add", "pro", "season", "look", "make", "set", "review", "offer", "sold"]);
const startsAtTop = (step: string | null) => TALL.has(step);

/** What a step is about is a product, or for an offer its sitting. */
const addressOf = (step: Step, productId?: string) => `${PAGE}?${new URLSearchParams({ step, ...(productId ? { p: productId } : {}) })}`;

/** The step is in the address, so the phone's Back button closes the camera and not the whole page. Next follows pushState without asking the server. */
function go(step: Step, productId?: string): void {
    // Back from the camera, the browser finds the place in the list again.
    window.history.scrollRestoration = startsAtTop(step) ? "manual" : "auto";
    window.history.pushState({ fromHome: true }, "", addressOf(step, productId));
}

function cameFromHome(): boolean {
    const state: unknown = window.history.state;
    return typeof state === "object" && state !== null && "fromHome" in state;
}

/** One step in the place of another: Back then leads home from it too. */
function goOn(step: Step, productId?: string): void {
    window.history.replaceState(cameFromHome() ? { fromHome: true } : null, "", addressOf(step, productId));
}

function goHome(): void {
    // Opened straight on a step (a share): there is no home behind it to go back to.
    if (cameFromHome()) window.history.back();
    else window.history.replaceState(null, "", PAGE);
}

const chooseStep = (kind: ToChoose["kind"]): Step => (kind === "set" ? "set" : "compare");

/** More than this are chosen from on one page on a phone, too. */
const ONE_BY_ONE = 5;

/** Product photos taken with the phone, or already on it, put on their products (Ali's picks B and C, 24 Dec 2026). */
export function ProductPhotosPage() {
    const { t } = useLanguage();
    const params = useSearchParams();
    const router = useRouter();
    const { can, isLoading } = usePermission();
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const allowed = can(PERMISSIONS.EDIT_PRODUCTS);
    const computer = useComputer() ?? false;
    const shelf = usePhotoShelf(allowed, computer);
    const { queue, waiting } = useProductPhotoQueue(allowed);
    const { edits: allEdits, loading: editsLoading } = usePhotoEdits(allowed);
    const offerPictures = useOfferPhotos(allowed && allEdits !== null);
    const sold = usePhotoResults(allowed && allEdits !== null);
    const [picked, setPicked] = useState<PreviewPhoto[]>([]);
    const [preparing, setPreparing] = useState(false);
    /** New photos are being asked for: their page stays until that is answered, though the list knows of them already. */
    const [starting, setStarting] = useState(false);
    /** What is chosen for many products: it waits while the shop's look is chosen. */
    const [many, setMany] = useState<ManyDraft>(NOTHING_CHOSEN);
    const [season] = useState(() => seasonNow(Date.now()));
    /** The new photos put on their products since the choosing began. */
    const [used, setUsed] = useState<readonly string[]>([]);

    const step = params.get("step");
    const shared = params.get("shared");
    const productId = params.get("p");
    /** Came from the product's own page, and goes back there. */
    const fromProduct = params.get("from") === "product";

    // A product put away since has no name or photo here to show beside its new one.
    const edits = useMemo<PhotoEdits | null>(() => {
        const onShelf = new Set(shelf.products.map((p) => p.id));
        return allEdits && { ...allEdits, groups: allEdits.groups.filter((group) => onShelf.has(group.productId)), sets: allEdits.sets.filter((set) => onShelf.has(set.productId)) };
    }, [allEdits, shelf.products]);
    /** New photos not decided yet, those only asked for on this phone too: they may take the free places first. */
    const open = waiting.filter((photo) => photo.pro && !photo.pro.refused).length + (edits?.groups.filter((group) => group.state !== "failed").length ?? 0) + (edits?.sets.reduce((sum, set) => sum + set.ready + set.working, 0) ?? 0) + offerPictures.sittings.filter(({ state }) => state !== "failed").length;

    // A message that photos are ready leads to whatever waits first.
    const arriving = step === "ready" && edits !== null && !offerPictures.loading;
    useEffect(() => {
        if (!arriving) return;
        const [first] = toChoose(edits);
        const together = computer || toChoose(edits).length > ONE_BY_ONE;
        const step = first && (together ? "review" : chooseStep(first.kind));
        const offer = first ? undefined : offerPictures.sittings.find(({ state }) => state === "ready");
        window.history.replaceState(null, "", step ? addressOf(step, together ? undefined : first.productId) : offer ? addressOf("offer", offer.id) : PAGE);
    }, [arriving, edits, computer, offerPictures.sittings]);

    // Choosing a product starts at the photos, and ends where the page says how the sending goes. Closing the camera keeps the place in the list.
    const stepBefore = useRef(step);
    useLayoutEffect(() => {
        if (startsAtTop(step) || startsAtTop(stepBefore.current)) window.scrollTo(0, 0);
        if (!startsAtTop(step)) window.history.scrollRestoration = "auto";
        stepBefore.current = step;
    }, [step]);

    const prepare = useCallback(
        async (files: File[]) => {
            if (files.length === 0) return;
            setPreparing(true);
            let unreadable = 0;
            // One at a time: twenty camera photos opened together are more memory than a mid-range phone has.
            for (const file of files) {
                try {
                    const blob = await photoFromFile(file);
                    const flaw = await checkPhoto(blob);
                    setPicked((prev) => [...prev, { id: crypto.randomUUID(), blob, flaw }]);
                } catch {
                    unreadable += 1;
                }
            }
            setPreparing(false);
            if (unreadable > 0) toast.error(t("photos.add.unreadable", { count: unreadable }));
        },
        [t],
    );

    // Photos sent with the phone's Share button.
    const tookShare = useRef(false);
    useEffect(() => {
        if (!shared || !allowed || tookShare.current) return;
        tookShare.current = true;
        const missed = () => {
            window.history.replaceState(null, "", PAGE);
            toast.error(t("photos.add.missed"));
        };
        if (shared !== "photos") {
            missed();
            return;
        }
        takeSharedPhotos().then(
            (files) => {
                // Opened again later from the phone's history: the photos went the first time.
                window.history.replaceState(null, "", files.length > 0 ? `${PAGE}?step=add` : PAGE);
                void prepare(files);
            },
            (error: unknown) => {
                console.error("[product-photos] shared photos not read", error);
                missed();
            },
        );
    }, [shared, allowed, prepare, t]);

    /** Photos chosen or dropped: with their product when it was chosen first. */
    const addFiles = (files: File[], productId?: string) => {
        if (files.length === 0) return;
        if (step !== "add") {
            setPicked([]);
            go("add", productId);
        }
        void prepare(files);
    };
    const over = useDroppedPhotos(computer && allowed && !shelf.failed && shelf.products.length > 0 && (step === null || step === "add"), addFiles);

    if (isLoading || (allowed && shelf.loading)) return <PhotosSkeleton />;
    if (!allowed) return <Notice text={t("photos.notAllowed")} />;
    if (shelf.failed) {
        return (
            <Notice text={t("photos.loadFailed")}>
                <button type="button" onClick={() => void shelf.reload()} className="h-12 rounded-2xl bg-foreground px-6 text-base font-bold text-background">{t("photos.retry")}</button>
            </Notice>
        );
    }

    if (step === "camera") {
        return (
            <ShelfCamera
                products={shelf.products}
                startWith={shelf.products.find((p) => p.id === productId) ?? null}
                queue={queue}
                waiting={waiting}
                edits={edits}
                open={open}
                onCodeKept={(id, code) =>
                    queryClient.setQueryData<ShelfProduct[]>(photoShelfKey(tenantId), (list) => list?.map((p) => (p.id === id ? { ...p, barcode: code } : p)))
                }
                onClose={goHome}
            />
        );
    }
    if (step === "ready" && (editsLoading || offerPictures.loading)) return <PhotosSkeleton />;
    if (step === "pro" || step === "season" || step === "look" || step === "make" || step === "compare" || step === "set" || step === "review") {
        if (editsLoading) return <PhotosSkeleton />;
        const product = shelf.products.find((p) => p.id === productId) ?? null;
        const leave = () => {
            setUsed([]);
            if (fromProduct && product) router.replace(`/products/${product.id}/edit`);
            else goHome();
        };
        const more = () => {
            setUsed([]);
            goOn("pro");
        };
        const opened = edits && product && !starting ? openedAs(product.id, edits) : null;
        if (edits && step === "look") return <ShopLookPage edits={edits} onSaved={goHome} onBack={goHome} />;
        if (edits && (step === "pro" || (step === "season" && season))) {
            return (
                <ProPhotos
                    key={step}
                    products={shelf.products}
                    edits={edits}
                    season={step === "season" ? season : null}
                    draft={many}
                    onDraft={setMany}
                    open={open}
                    onBack={goHome}
                    onLook={() => go("look")}
                    onCompare={(id) => goOn(chooseStep(openedAs(id, edits) ?? "one"), id)}
                    onStarted={goHome}
                    onShoot={computer ? goHome : () => goOn("camera")}
                />
            );
        }
        if (edits && step === "review") {
            return <ReviewPhotos products={shelf.products} edits={edits} onLook={({ set, productId: id }) => go(set ? "set" : "compare", id)} onBack={goHome} />;
        }
        if (edits && step === "make" && opened === null && product?.imageUrl) {
            return <MakePage key={product.id} productId={product.id} name={product.name} photo={product.imageUrl} edits={edits} open={open} onStarting={setStarting} onStarted={leave} season={season} onLook={() => go("look")} onAdd={(files) => addFiles(files, product.id)} onShoot={computer ? null : () => go("camera", product.id)} onBack={leave} />;
        }
        if (edits && product && (step === "set" || (step === "make" && opened === "set"))) {
            const set = edits.sets.find((one) => one.productId === product.id) ?? null;
            const next = set && nextToChoose(toChoose(edits), set.id);
            return (
                <PhotoSetPage
                    key={product.id}
                    product={product}
                    set={set}
                    edits={edits}
                    used={used}
                    onUsed={(urls) => setUsed((known) => [...known, ...urls])}
                    onNext={next && (() => goOn(chooseStep(next.kind), next.productId))}
                    onMore={more}
                    onBack={leave}
                />
            );
        }
        if (edits && (step === "compare" || opened === "one")) {
            const set = toChoose(edits).find(({ kind }) => kind === "set");
            return (
                <ComparePhotos
                    products={shelf.products}
                    edits={edits}
                    startWith={productId}
                    used={used}
                    onUsed={(url) => setUsed((known) => [...known, url])}
                    onSet={set ? () => goOn("set", set.productId) : null}
                    onClose={leave}
                    onMore={more}
                />
            );
        }
    }
    if (step === "offer") {
        if (editsLoading || offerPictures.loading) return <PhotosSkeleton />;
        const sitting = offerPictures.sittings.find(({ id }) => id === productId);
        const its = sitting && offerProducts(sitting.productIds, new Map(shelf.products.map((product) => [product.id, product])));
        if (edits && sitting && its) return <OfferReadyPage key={sitting.id} sitting={sitting} products={its} offers={offerPictures} offer={edits.offer} onDone={goHome} onBack={goHome} />;
        if (edits && offerPictures.open) return <OfferPickPage products={shelf.products} offers={offerPictures} edits={edits} open={open} onStarted={(id) => goOn("offer", id)} onBack={goHome} />;
    }
    if (step === "sold") {
        if (editsLoading || sold.loading) return <PhotosSkeleton />;
        const product = shelf.products.find(({ id }) => id === productId);
        const result = sold.results.find(({ product_id }) => product_id === productId);
        if (edits && product && result) {
            return (
                <SoldPage
                    key={result.id}
                    result={result}
                    name={product.name}
                    decide={sold.decide}
                    onMany={() => {
                        setMany(NOTHING_CHOSEN);
                        goOn("pro");
                    }}
                    onMake={() => goOn("make", product.id)}
                    onBack={goHome}
                />
            );
        }
    }
    if (step === "add") {
        return (
            <GalleryPhotos
                photos={picked}
                preparing={preparing}
                products={shelf.products}
                startWith={shelf.products.find((p) => p.id === productId)?.id ?? null}
                edits={edits}
                open={open}
                onAdd={(files) => void prepare(files)}
                onRemove={(id) => setPicked((prev) => prev.filter((p) => p.id !== id))}
                onSave={async (id, background) => {
                    try {
                        await queue.add(id, picked.map((p) => p.blob), { background });
                    } catch (error) {
                        console.error("[product-photos] photos not kept", error);
                        toast.error(t("photos.noRoom"));
                        return;
                    }
                    setPicked([]);
                    toast.success(t("photos.add.done"));
                    goHome();
                }}
                onBack={() => {
                    setPicked([]);
                    goHome();
                }}
            />
        );
    }
    return (
        <PhotosHome
            products={shelf.products}
            queue={queue}
            waiting={waiting}
            edits={edits}
            onWalk={() => go("camera")}
            onShoot={(product) => go("camera", product.id)}
            onFiles={addFiles}
            computer={computer}
            over={over}
            editsLoading={editsLoading}
            onMany={() => {
                setMany(NOTHING_CHOSEN);
                go("pro");
            }}
            season={season}
            onSeason={() => {
                setMany(NOTHING_CHOSEN);
                go("season");
            }}
            onLook={() => go("look")}
            onMake={(product) => go("make", product.id)}
            onOpen={(product) => go(chooseStep((edits && openedAs(product.id, edits)) ?? "one"), product.id)}
            sittings={offerPictures.sittings}
            onOffer={offerPictures.open ? (sitting) => go("offer", sitting) : null}
            results={sold.results}
            onSold={(id) => go("sold", id)}
            onChoose={(first) => (computer || (edits && toChoose(edits).length > ONE_BY_ONE) ? go("review") : go(chooseStep(first.kind), first.productId))}
        />
    );
}

function Notice({ text, children }: { text: string; children?: ReactNode }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div dir={dir} className="mx-auto flex min-h-[70dvh] max-w-xl flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-lg leading-relaxed text-foreground">{text}</p>
            {children}
            <QuietLink href="/products" className="flex h-12 items-center px-4 text-base font-bold text-[var(--foreground-muted)]">{t("photos.back")}</QuietLink>
        </div>
    );
}

export function PhotosSkeleton() {
    return (
        <div aria-hidden className="mx-auto max-w-xl space-y-5 px-4 pt-3 md:max-w-[1480px]">
            <div className="h-12 w-52 animate-pulse rounded-2xl bg-foreground/8" />
            <WallSkeleton />
        </div>
    );
}
