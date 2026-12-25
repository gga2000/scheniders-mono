"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { photoShelfKey, usePhotoShelf } from "@/hooks/use-photo-shelf";
import { useProductPhotoQueue } from "@/hooks/use-product-photo-queue";
import { toast } from "@/hooks/use-toast";
import { PERMISSIONS } from "@/lib/permissions";
import { takeSharedPhotos } from "@/lib/product-photos/shared-files";
import type { ShelfProduct } from "@/lib/product-photos/shelf";
import { photoFromFile } from "@/lib/product-photos/shrink";
import { GalleryPhotos } from "./gallery-photos";
import type { PreviewPhoto } from "./photo-previews";
import { PhotosHome } from "./photos-home";
import { ShelfCamera } from "./shelf-camera";

const PAGE = "/products/photos";

/** The step is in the address, so the phone's Back button closes the camera and not the whole page. Next follows pushState without asking the server. */
function go(step: "camera" | "add", productId?: string): void {
    // Back from the camera, the browser finds the place in the list again; back from adding, the page starts at the top.
    window.history.scrollRestoration = step === "add" ? "manual" : "auto";
    const query = new URLSearchParams({ step, ...(productId ? { p: productId } : {}) });
    window.history.pushState({ fromHome: true }, "", `${PAGE}?${query}`);
}

function goHome(): void {
    const state: unknown = window.history.state;
    // Opened straight on a step (a share): there is no home behind it to go back to.
    if (typeof state === "object" && state !== null && "fromHome" in state) window.history.back();
    else window.history.replaceState(null, "", PAGE);
}

/** Product photos taken with the phone, or already on it, put on their products (Ali's picks B and C, 24 Dec 2026). */
export function ProductPhotosPage() {
    const { t } = useLanguage();
    const params = useSearchParams();
    const { can, isLoading } = usePermission();
    const { tenantId } = useAuth();
    const queryClient = useQueryClient();
    const allowed = can(PERMISSIONS.EDIT_PRODUCTS);
    const shelf = usePhotoShelf(allowed);
    const { queue, waiting } = useProductPhotoQueue(allowed);
    const [picked, setPicked] = useState<PreviewPhoto[]>([]);
    const [preparing, setPreparing] = useState(false);

    const step = params.get("step");
    const shared = params.get("shared");

    // Choosing a product starts at the photos, and ends where the page says how the sending goes. Closing the camera keeps the place in the list.
    const stepBefore = useRef(step);
    useLayoutEffect(() => {
        if (step === "add" || stepBefore.current === "add") window.scrollTo(0, 0);
        if (step !== "add") window.history.scrollRestoration = "auto";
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
                    setPicked((prev) => [...prev, { id: crypto.randomUUID(), blob }]);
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
        const id = params.get("p");
        return (
            <ShelfCamera
                products={shelf.products}
                startWith={shelf.products.find((p) => p.id === id) ?? null}
                queue={queue}
                waiting={waiting}
                onCodeKept={(productId, code) =>
                    queryClient.setQueryData<ShelfProduct[]>(photoShelfKey(tenantId), (list) => list?.map((p) => (p.id === productId ? { ...p, barcode: code } : p)))
                }
                onClose={goHome}
            />
        );
    }
    if (step === "add") {
        return (
            <GalleryPhotos
                photos={picked}
                preparing={preparing}
                products={shelf.products}
                onAdd={(files) => void prepare(files)}
                onRemove={(id) => setPicked((prev) => prev.filter((p) => p.id !== id))}
                onSave={async (productId) => {
                    try {
                        await queue.add(productId, picked.map((p) => p.blob));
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
            onWalk={() => go("camera")}
            onShoot={(product) => go("camera", product.id)}
            onFiles={(files) => {
                if (files.length === 0) return;
                setPicked([]);
                void prepare(files);
                go("add");
            }}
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
        <div aria-hidden className="mx-auto max-w-xl space-y-5 px-4 pt-3">
            <div className="h-12 w-40 animate-pulse rounded-2xl bg-foreground/8" />
            <div className="h-44 animate-pulse rounded-[28px] bg-foreground/8" />
            <div className="h-12 animate-pulse rounded-2xl bg-foreground/8" />
            <div className="h-72 animate-pulse rounded-3xl bg-foreground/8" />
        </div>
    );
}
