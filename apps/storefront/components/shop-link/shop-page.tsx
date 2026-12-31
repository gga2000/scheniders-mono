"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { viewCart } from "@/lib/shop-link/cart";
import type { ShopAnswer } from "@/lib/shop-link/answers";
import type { ShopCall } from "@/lib/shop-link/calls";
import type { ShopPageData } from "@/lib/shop-link/page-data";
import { SHOP_WORDS, type ShopLocale } from "@/lib/shop-link/words";
import { cn } from "@scheniders/shared";
import { whatsappLink } from "@scheniders/sections/helpers/whatsapp";
import { AccountTab } from "./account/account-tab";
import { GoodsTab } from "./goods/goods-tab";
import { SendBar } from "./goods/send-bar";
import { ListsTab } from "./lists/lists-tab";
import { GOOD_NOTE, NOTE, TEXT } from "./look";
import { ShopHead } from "./shop-head";
import { ShopProvider, type ShopDesk, type ShopTab } from "./shop-context";
import { ShopTabs } from "./shop-tabs";
import { sendCall } from "./send-call";
import { useKeptCart } from "./use-kept-cart";

/** Away longer than this, and coming back reads the page again. */
const STALE_MS = 60_000;
/** While the shutter is down, an open page looks this often whether it went up. */
const SHUT_LOOK_MS = 60_000;

/** What came of the last thing it pressed. */
interface News {
  good: boolean;
  text: string;
}

interface Props {
  page: ShopPageData;
  store: string;
  tenantId: string;
  code: string;
  locale: ShopLocale;
  whatsapp: string | null;
  first: ShopTab;
}

/** A wholesale shop's own page: what it can order and for how much, its account, and its lists. */
export function ShopPage({ page, store, tenantId, code, locale, whatsapp, first }: Props) {
  const words = SHOP_WORDS[locale];
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [tab, setTab] = useState(first);
  const [sending, setSending] = useState(false);
  const [news, setNews] = useState<News | null>(null);
  const { cart, pick, putList } = useKeptCart(code);
  const view = useMemo(() => viewCart(page.goods, cart.dozens, page.bulk_dozens), [page.goods, page.bulk_dozens, cart.dozens]);

  const refresh = useCallback(() => startRefresh(() => router.refresh()), [router]);

  // Each place keeps where it was scrolled to.
  const stoodAt = useRef<Partial<Record<ShopTab, number>>>({});
  const go = useCallback(
    (next: ShopTab) => {
      stoodAt.current[tab] = window.scrollY;
      if (next === tab) window.scrollTo({ top: 0, behavior: "smooth" });
      setTab(next);
      const url = new URL(window.location.href);
      if (next === "goods") url.searchParams.delete("see");
      else url.searchParams.set("see", next);
      window.history.replaceState(null, "", url);
    },
    [tab],
  );
  useLayoutEffect(() => {
    window.scrollTo(0, stoodAt.current[tab] ?? 0);
  }, [tab]);

  useEffect(() => {
    void sendCall(tenantId, code, { say: "seen" });
  }, [tenantId, code]);

  useEffect(() => {
    let left = Date.now();
    const onChange = () => {
      if (document.visibilityState === "hidden") left = Date.now();
      else if (Date.now() - left > STALE_MS) refresh();
    };
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, [refresh]);

  const shut = page.shut !== null;
  useEffect(() => {
    if (!shut) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, SHUT_LOOK_MS);
    return () => clearInterval(timer);
  }, [shut, refresh]);

  const say = useCallback((answer: Exclude<ShopAnswer, "ok">) => (answer === "busy" ? words.busy : answer === "failed" ? words.failed : words.refused[answer]), [words]);
  const tell = useCallback(
    async (call: ShopCall) => {
      setSending(true);
      const answer = await sendCall(tenantId, code, call);
      setSending(false);
      setNews(answer !== "ok" ? { good: false, text: say(answer) } : call.say === "ask" ? { good: true, text: words.sent } : null);
      // Written or refused, what stands here is old now. Unheard, it is not.
      if (answer !== "busy" && answer !== "failed") refresh();
      return answer === "ok";
    },
    [tenantId, code, say, words, refresh],
  );
  const chat = useCallback((text: string) => whatsappLink(whatsapp, text), [whatsapp]);

  const busy = sending || refreshing;
  const desk = useMemo<ShopDesk>(() => ({ page, words, chat, go, dozens: cart.dozens, pick, putList, tell, busy }), [page, words, chat, go, cart.dozens, pick, putList, tell, busy]);

  return (
    <ShopProvider value={desk}>
      <div className={cn("min-h-dvh bg-[#f5f0e8] text-[#1d1715] [color-scheme:light]", TEXT)}>
        <ShopHead store={store} />
        <main className={cn("mx-auto max-w-[560px] px-3", tab === "goods" ? "pb-[190px]" : "pb-[110px]")}>
          {news && tab !== "goods" && <p role="status" className={cn(news.good ? GOOD_NOTE : NOTE, "mt-3")}>{news.text}</p>}
          <div hidden={tab !== "goods"}><GoodsTab /></div>
          {tab === "account" && <AccountTab />}
          {tab === "lists" && <ListsTab />}
        </main>
        <div className="fixed inset-x-0 bottom-0 z-20 bg-white">
          {tab === "goods" && !shut && <SendBar id={cart.id} view={view} trouble={news && !news.good ? news.text : null} onOpen={() => setNews(null)} />}
          <ShopTabs tab={tab} onTab={(next) => { setNews(null); go(next); }} />
        </div>
      </div>
    </ShopProvider>
  );
}
