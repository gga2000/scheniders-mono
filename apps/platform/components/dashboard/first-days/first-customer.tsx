"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Download, MessageCircle } from "lucide-react";
import { z } from "zod";
import { FERMI_DISPLAY } from "@/app/fonts/baloo";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useSupportThread } from "@/hooks/use-support";
import { toast } from "@/hooks/use-toast";
import { drawStory, loadStoryPhoto } from "@/lib/draw-story";
import { FIRST_CUSTOMER_ID } from "@/lib/first-days";
import { supabase } from "@/lib/supabase";
import { cn, formatIQDText } from "@/lib/utils";
import { useSupportStore } from "@/store/use-support-store";

const BUTTON =
    "inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-bold text-white hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5243B] focus-visible:ring-offset-2 disabled:opacity-60";

const storyProductSchema = z.object({ name: z.string(), price: z.number(), image_url: z.string() });

/** The product the story picture is about: the newest one a shopper can buy that has a photo. */
function useStoryProduct(tenantId: string) {
    return useQuery({
        queryKey: ["first-days-story-product", tenantId],
        queryFn: async () => {
            const { data, error } = await supabase
                .from("products")
                .select("name, price, image_url")
                .eq("tenant_id", tenantId)
                .eq("status", "active")
                .eq("is_visible", true)
                .eq("is_supply", false)
                .gt("price", 0)
                .not("image_url", "is", null)
                .neq("image_url", "")
                .order("created_at", { ascending: false })
                .limit(1)
                .maybeSingle();
            if (error) throw error;
            return data ? storyProductSchema.parse(data) : null;
        },
        staleTime: 5 * 60_000,
    });
}

/**
 * Day 3 and no order yet: three things ready to send, so the first customer
 * comes from the people the merchant already knows (Ali's vote, 24 Dec).
 */
export function FirstCustomer({ tenantId, shopName, url }: { tenantId: string; shopName: string; url: string | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <section id={FIRST_CUSTOMER_ID} aria-labelledby="first-customer-title" data-testid="first-days-first-customer" className="grid scroll-mt-6 gap-5">
            <h2 id="first-customer-title" dir={dir} className={cn(FERMI_DISPLAY, "text-left text-3xl font-extrabold text-foreground")}>
                {t("firstDays.first.title")}
            </h2>
            <div className="grid gap-6 lg:grid-cols-3">
                <StoryCard tenantId={tenantId} shopName={shopName} url={url} />
                <MessageCard url={url} />
                <TeamCard />
            </div>
        </section>
    );
}

function Card({ title, picture, children }: { title: string; picture: ReactNode; children: ReactNode }) {
    const dir = useTextDir();
    return (
        <div className="flex flex-col gap-5 rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)] p-6">
            <div className="grid h-[300px] place-items-center">{picture}</div>
            <h3 dir={dir} className="text-center text-lg font-bold text-foreground">{title}</h3>
            <div className="mt-auto">{children}</div>
        </div>
    );
}

function StoryCard({ tenantId, shopName, url }: { tenantId: string; shopName: string; url: string | null }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { data: product, isPending } = useStoryProduct(tenantId);
    const canvas = useRef<HTMLCanvasElement>(null);
    const [drawn, setDrawn] = useState(false);

    useEffect(() => {
        const el = canvas.current;
        if (!el || isPending || !url) return;
        let live = true;
        const family = getComputedStyle(el).fontFamily;
        const price = product ? formatIQDText(product.price, language === "ar" ? "ar" : "en") : "";
        const words = `${shopName}${product?.name ?? ""}${price}`;
        void Promise.all([
            product ? loadStoryPhoto(product.image_url) : null,
            // A canvas does not redraw itself when the face arrives. Without it the words come in the page's own.
            document.fonts?.load(`800 100px ${family}`, words).catch(() => undefined),
        ]).then(([photo]) => {
            if (!live) return;
            drawStory(el, { shop: shopName, product: product?.name ?? "", price, address: url.replace(/^https?:\/\//, ""), photo, family });
            setDrawn(true);
        });
        return () => {
            live = false;
        };
    }, [product, isPending, shopName, url, language]);

    const download = (): void => {
        canvas.current?.toBlob((blob) => {
            if (!blob) {
                toast.error(t("firstDays.story.failed"));
                return;
            }
            const href = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = href;
            link.download = "story.png";
            link.click();
            URL.revokeObjectURL(href);
        }, "image/png");
    };

    return (
        <Card
            title={t("firstDays.story.title")}
            picture={
                <canvas
                    ref={canvas}
                    aria-hidden="true"
                    className={cn(FERMI_DISPLAY, "h-[300px] w-[169px] rounded-2xl bg-[#d91f36] shadow-[0_18px_44px_-20px_rgba(29,23,21,0.55)]")}
                />
            }
        >
            <button type="button" onClick={download} disabled={!drawn} data-testid="first-days-story-get" className={cn(BUTTON, "bg-[#1d1715]")}>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span dir={dir}>{t("firstDays.story.get")}</span>
            </button>
        </Card>
    );
}

function MessageCard({ url }: { url: string | null }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [copied, setCopied] = useState(false);
    const text = t("firstDays.message.text", { url: url ?? "" });
    const copy = (): void => {
        navigator.clipboard.writeText(text).then(
            () => setCopied(true),
            () => toast({ title: text, duration: 10_000 }),
        );
    };
    return (
        <Card
            title={t("firstDays.message.title")}
            picture={
                <p dir={dir} className="max-w-[260px] whitespace-pre-line break-words rounded-3xl rounded-tr-md bg-[#d9fdd3] px-5 py-4 text-lg font-medium leading-relaxed text-[#1d1715] shadow-sm">
                    {text}
                </p>
            }
        >
            <button type="button" onClick={copy} disabled={!url} data-testid="first-days-message-copy" className={cn(BUTTON, "bg-[#1d1715]")}>
                {copied ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
                <span dir={dir}>{t(copied ? "firstDays.message.copied" : "firstDays.message.copy")}</span>
            </button>
        </Card>
    );
}

/** Our support: their WhatsApp when it is set up, the chat inside Fermi otherwise. */
function TeamCard() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const thread = useSupportThread(false);
    const openChat = useSupportStore((s) => s.open);
    const whatsapp = thread.data?.whatsapp ?? null;
    const words = (
        <>
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span dir={dir}>{t("firstDays.team.write")}</span>
        </>
    );
    return (
        <Card
            title={t("firstDays.team.title")}
            picture={
                <span className="grid h-40 w-40 place-items-center rounded-full bg-[#ffd29a]">
                    <MessageCircle className="h-16 w-16 text-[#1d1715]" strokeWidth={1.75} aria-hidden="true" />
                </span>
            }
        >
            {whatsapp ? (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer" data-testid="first-days-team" className={cn(BUTTON, "bg-[#E5243B]")}>
                    {words}
                </a>
            ) : (
                <button type="button" onClick={() => openChat()} data-testid="first-days-team" className={cn(BUTTON, "bg-[#E5243B]")}>
                    {words}
                </button>
            )}
        </Card>
    );
}
