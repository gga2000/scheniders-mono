import Image from "next/image";
import { AlertTriangle, Check, MessageCircle } from "lucide-react";
import type { CheckedProduct, LocaleCode, PieceAnswer } from "@scheniders/shared";
import { isOptimizableImageHost } from "@scheniders/sections/helpers/image";
import { cardName } from "@scheniders/sections/helpers/product-name";
import { readingRowClass } from "@scheniders/sections/helpers/reading";
import { checksText, pieceCheckString, soldDay } from "@scheniders/sections/piece-check/strings";
import { cn } from "@/lib/utils";
import { PieceForm } from "./piece-form";

export type PieceLookup = PieceAnswer | { state: "busy" };

interface Props {
  /** Null when no number was given yet: the page asks for it. */
  lookup: PieceLookup | null;
  code: string;
  locale: LocaleCode;
  /** Today in Baghdad, `2026-12-24`. */
  today: string;
  shop: { name: string; logo: string | null };
  /** The class that loads the shop name's face. */
  fontClass: string;
  formAction: string;
  /** The shop's WhatsApp with this number in the message; null when it has none. */
  askHref: string | null;
}

/** The whole «تأكد من قطعتك» page: one answer, big, and nothing to sell under it. */
export function PieceAnswerView({ lookup, code, locale, today, shop, fontClass, formAction, askHref }: Props) {
  const say = (key: Parameters<typeof pieceCheckString>[0], vars?: Record<string, string>) => pieceCheckString(key, locale, vars);
  const sold = lookup?.state === "sold" ? lookup : null;
  const genuine = sold !== null && !sold.copied;
  const product = lookup && "product" in lookup ? lookup.product : null;
  const form = <PieceForm action={formAction} locale={locale} />;

  return (
    <div data-piece-check={sold?.copied ? "copied" : (lookup?.state ?? "form")} className="flex min-h-dvh flex-col bg-[#fffdf8] px-7 pb-8 pt-10 text-center text-[#1d1715]">
      <header className={cn("flex flex-col items-center gap-3", fontClass)}>
        {/* Merchants upload logos of any shape and host: shown as they are. */}
        {shop.logo && <Image src={shop.logo} alt="" width={56} height={56} unoptimized className="size-14 rounded-full object-contain" />}
        <p className="text-[34px] font-bold leading-tight text-[#6a2a35] [font-family:var(--pl-ruqaa),var(--pl-ruqaa-latin),serif]">
          <bdi>{shop.name}</bdi>
        </p>
      </header>

      {product ? <Piece product={product} genuine={genuine} /> : lookup && <Mark genuine={false} className="mx-auto mt-14" />}

      {!lookup && (
        <>
          <h1 className="mt-16 text-[28px] font-bold leading-snug">{say("title")}</h1>
          <p className="mt-1.5 text-base text-[#7d7467]">{say("typeIt")}</p>
          {form}
        </>
      )}
      {sold && genuine && (
        <>
          <h1 className="mt-5 text-[28px] font-bold leading-snug">{say("sold")}</h1>
          <ProductLine product={sold.product} locale={locale} />
          <dl className="mt-7">
            {[
              { label: say("soldOn"), value: soldDay(sold.sold_on, today, locale) },
              { label: say("number"), value: sold.number },
              { label: say("checked"), value: sold.times === 1 ? say("first") : checksText(sold.times, sold.phones, locale) },
            ].map(({ label, value }) => (
              <div key={label} className={cn("flex min-h-[52px] items-center justify-between gap-4 border-t border-[#ece3d3] py-2 text-base", readingRowClass(locale))}>
                <dt className="shrink-0 text-[#7d7467]">{label}</dt>
                <dd className="min-w-0 break-words font-semibold">
                  <bdi>{value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-auto pt-10 text-sm leading-relaxed text-[#7d7467]">{say("note")}</p>
        </>
      )}
      {sold?.copied && <Trouble title={say("copied")} body={say("copiedBody", { checks: checksText(sold.times, sold.phones, locale) })} />}
      {lookup?.state === "not_sold" && <Trouble title={say("notSold")} body={say("notSoldBody")} />}
      {lookup?.state === "busy" && <Trouble title={say("busy")} body={say("busyBody")} />}
      {lookup?.state === "unknown" && (
        <>
          <Trouble title={say("unknown")} body={say("unknownBody")} />
          <PieceForm action={formAction} locale={locale} typed={code} />
        </>
      )}

      {lookup && !genuine && askHref && (
        <a
          href={askHref}
          target="_blank"
          rel="noopener noreferrer"
          className={cn("mt-5 flex h-14 items-center justify-center gap-2.5 rounded-2xl text-[17px] font-semibold", readingRowClass(locale), lookup.state === "unknown" ? "border border-[#1d1715]/20" : "bg-[#1d1715] text-white")}
        >
          <MessageCircle className="size-5" aria-hidden />
          {say("ask")}
        </a>
      )}
    </div>
  );
}

function Piece({ product, genuine }: { product: CheckedProduct; genuine: boolean }) {
  return (
    <div className="mx-auto mt-8">
      <div className="size-[204px] overflow-hidden rounded-b-[20px] rounded-t-[102px] bg-[#efe6d6]">
        {product.image_url && (
          <Image
            src={product.image_url}
            alt=""
            width={204}
            height={204}
            priority
            unoptimized={!isOptimizableImageHost(product.image_url)}
            className={cn("size-full object-cover", !genuine && "opacity-55")}
          />
        )}
      </div>
      <Mark genuine={genuine} className="relative mx-auto -mt-6" />
    </div>
  );
}

function Mark({ genuine, className }: { genuine: boolean; className: string }) {
  const Icon = genuine ? Check : AlertTriangle;
  return (
    <span className={cn("grid size-12 place-items-center rounded-full shadow-[0_0_0_6px_#fffdf8]", genuine ? "bg-[#17803f] text-white" : "bg-[#e9a23b] text-[#2a1b05]", className)}>
      <Icon className="size-6" strokeWidth={genuine ? 3 : 2.2} aria-hidden />
    </span>
  );
}

function ProductLine({ product, locale }: { product: CheckedProduct; locale: LocaleCode }) {
  const size = product.variant ?? (product.size_ml ? `${product.size_ml} ${locale === "en" ? "ml" : "مل"}` : null);
  return (
    <p className={cn("mt-1 flex flex-wrap items-center justify-center gap-x-2 text-[17px] text-[#7d7467]", readingRowClass(locale))}>
      <bdi>{cardName(product)}</bdi>
      {size && (
        <>
          <span className="size-1 rounded-full bg-current opacity-60" aria-hidden />
          <bdi>{size}</bdi>
        </>
      )}
    </p>
  );
}

function Trouble({ title, body }: { title: string; body: string }) {
  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold leading-snug">{title}</h1>
      <p className="mt-1.5 text-balance text-[17px] leading-relaxed text-[#7d7467]">{body}</p>
    </>
  );
}
