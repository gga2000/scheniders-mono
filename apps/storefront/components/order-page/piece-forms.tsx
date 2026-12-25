"use client";

import { useEffect, useState } from "react";
import { EXCHANGE_REASONS, type ExchangeReason } from "@scheniders/shared/order-page";
import type { LocaleCode } from "@scheniders/shared";
import { formatPrice } from "@scheniders/sections/helpers/format";
import { readingRowClass, readingTextClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { ReceiptRow, SOFT_RECEIPT } from "@scheniders/sections/helpers/soft-commerce";
import { cn } from "@scheniders/sections/helpers/utils";
import type { OrderPageLine, PickerProduct } from "@/lib/order-page-view";
import type { FormProps } from "./contact-forms";
import { Choices, SubmitRow, type Say } from "./parts";
import { LineImage, ProductPicker, pickedPrice, pickedReady, type Picked } from "./product-picker";
import { ERROR_LINE, EXCHANGE_LABEL, S } from "./strings";
import { fetchPicker } from "./use-order-page";

export interface PieceFormProps extends FormProps {
  tenantId: string;
}

function LineChoice({ lines, value, onPick, locale, label }: { lines: OrderPageLine[]; value: number; onPick: (index: number) => void; locale: LocaleCode; label: string }) {
  return (
    <fieldset>
      <legend className={cn("mb-2 block w-full font-bk-body text-[13px] font-bold text-bk-ink-soft", readingTextClass(locale))}>{label}</legend>
      <div className="space-y-2">
        {lines.map((l) => (
          <button
            key={l.index}
            type="button"
            aria-pressed={l.index === value}
            onClick={() => onPick(l.index)}
            className={cn(
              "flex w-full items-center gap-3 rounded-bk-card border-bk p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus",
              readingRowClass(locale),
              l.index === value ? "border-bk-ink" : "border-bk-divider",
            )}
          >
            <LineImage src={l.image_url} />
            <span className={cn("min-w-0 flex-1 font-bk-body text-sm font-bold", readingTextClass(locale))}>
              {l.name}
              {l.variant_name ? <span className="block text-[13px] font-normal text-bk-ink-soft">{l.variant_name}</span> : null}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function moneyLine(difference: number, locale: LocaleCode, t: Say): string {
  if (difference === 0) return t(S.sameTotal);
  return t(difference > 0 ? S.adds : S.lowers).replace("{amount}", formatPrice(Math.abs(difference), locale));
}

/** The product a line names, as the store sells it today. */
function useLineProduct(tenantId: string, productId: string | undefined): PickerProduct | "loading" | "failed" {
  const [state, setState] = useState<{ id: string; product: PickerProduct | "failed" } | null>(null);
  useEffect(() => {
    if (!productId) return;
    let active = true;
    void fetchPicker(tenantId, productId).then((list) => {
      if (active) setState({ id: productId, product: list?.[0] ?? "failed" });
    });
    return () => {
      active = false;
    };
  }, [tenantId, productId]);
  return state && state.id === productId ? state.product : "loading";
}

export function SwapForm({ order, tenantId, locale, t, busy, error, submit }: PieceFormProps) {
  const lines = order.lines.filter((l) => l.can_swap);
  const [index, setIndex] = useState(lines[0]?.index ?? -1);
  const [variantId, setVariantId] = useState<string | null>(null);
  const line = lines.find((l) => l.index === index);
  const product = useLineProduct(tenantId, line?.product_id);
  if (!line) return null;
  const now = typeof product === "object" ? product.variants.find((v) => v.id === line.variant_id) : undefined;
  const next = typeof product === "object" ? product.variants.find((v) => v.id === variantId) : undefined;
  const difference = next ? (next.price === now?.price ? 0 : next.price - line.price) * line.quantity : null;
  return (
    <div className="space-y-4">
      {lines.length > 1 ? (
        <LineChoice
          label={t(S.whichPiece)}
          lines={lines}
          value={index}
          locale={locale}
          onPick={(i) => {
            setIndex(i);
            setVariantId(null);
          }}
        />
      ) : null}
      {product === "loading" ? <p className="py-4 text-center font-bk-body text-sm text-bk-ink-soft">{t(S.loading)}</p> : null}
      {product === "failed" ? <p role="alert" className="py-4 text-center font-bk-body text-sm font-bold text-bk-danger">{t(ERROR_LINE.sold_out)}</p> : null}
      {typeof product === "object" ? (
        <Choices
          label={t(S.pickSize)}
          locale={locale}
          value={variantId ?? line.variant_id}
          onPick={setVariantId}
          options={product.variants.map((v) => ({ value: v.id, label: v.name }))}
        />
      ) : null}
      <SubmitRow
        label={t(S.save)}
        sub={difference === null ? undefined : <bdi>{moneyLine(difference, locale, t)}</bdi>}
        busy={busy}
        disabled={variantId === null || variantId === line.variant_id}
        error={error}
        locale={locale}
        onClick={() => variantId && submit({ action: "swap", line: line.index, variant_id: variantId })}
      />
    </div>
  );
}

export function AddForm({ tenantId, locale, t, busy, error, submit }: PieceFormProps) {
  const [picked, setPicked] = useState<Picked | null>(null);
  return (
    <div>
      <ProductPicker tenantId={tenantId} locale={locale} t={t} picked={picked} onPick={setPicked} />
      <SubmitRow
        label={t(S.addThis)}
        sub={picked ? <bdi>{moneyLine(pickedPrice(picked), locale, t)}</bdi> : undefined}
        busy={busy}
        disabled={!pickedReady(picked)}
        error={error}
        locale={locale}
        onClick={() => pickedReady(picked) && submit({ action: "add", product_id: picked.product.id, variant_id: picked.variantId })}
      />
    </div>
  );
}

export function ExchangeForm({ order, tenantId, locale, t, busy, error, submit, fee }: PieceFormProps & { fee: number | null }) {
  const lines = order.lines.filter((l) => l.price > 0);
  const [index, setIndex] = useState(lines[0]?.index ?? -1);
  const [reason, setReason] = useState<ExchangeReason | null>(null);
  const [other, setOther] = useState(false);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const line = lines.find((l) => l.index === index);
  const same = useLineProduct(tenantId, line?.product_id);
  if (!line) return null;
  // A product no longer sold can only be exchanged for another one.
  const another = other || same === "failed";
  const want: Picked | null = another ? picked : typeof same === "object" ? { product: same, variantId } : null;
  const ready = pickedReady(want);
  const rtl = readsRtl(locale);
  return (
    <div className="space-y-5">
      <LineChoice
        label={t(S.whichPiece)}
        lines={lines}
        value={index}
        locale={locale}
        onPick={(i) => {
          setIndex(i);
          setVariantId(null);
        }}
      />
      <Choices label={t(S.why)} locale={locale} value={reason} onPick={setReason} options={EXCHANGE_REASONS.map((r) => ({ value: r, label: t(EXCHANGE_LABEL[r]) }))} />
      <div className="space-y-2">
        <p className={cn("font-bk-body text-[13px] font-bold text-bk-ink-soft", readingTextClass(locale))}>{t(S.wantWhat)}</p>
        {another ? (
          <ProductPicker tenantId={tenantId} locale={locale} t={t} picked={picked} onPick={setPicked} />
        ) : typeof same === "object" && same.variants.length > 0 ? (
          <Choices label={t(S.pickSize)} locale={locale} value={variantId} onPick={setVariantId} options={same.variants.map((v) => ({ value: v.id, label: v.name }))} />
        ) : null}
        {same !== "failed" ? (
          <button
            type="button"
            onClick={() => setOther(!other)}
            className={cn("block min-h-11 w-full font-bk-body text-sm font-bold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus", readingTextClass(locale))}
          >
            {t(other ? S.sameProduct : S.otherProduct)}
          </button>
        ) : null}
      </div>
      {ready ? (
        <div className={cn(SOFT_RECEIPT, "divide-y divide-dashed divide-bk-divider px-4")}>
          <ReceiptRow rtl={rtl} label={t(S.difference)} value={<bdi>{moneyLine(pickedPrice(want) - line.price, locale, t)}</bdi>} />
          {fee !== null ? <ReceiptRow rtl={rtl} label={t(S.exchangeFee)} value={<bdi>{formatPrice(fee, locale)}</bdi>} /> : null}
        </div>
      ) : null}
      <p className={cn("font-bk-body text-[13px] text-bk-ink-soft", readingTextClass(locale))}>
        {t(S.exchangeBody)} {fee === null ? t(S.exchangeFeeUnknown) : null}
      </p>
      <SubmitRow
        label={t(S.sendExchange)}
        busy={busy}
        disabled={!ready || reason === null}
        error={error}
        locale={locale}
        onClick={() =>
          ready &&
          reason !== null &&
          submit({ action: "exchange", line: line.index, reason, want_product_id: want.product.id, want_variant_id: want.variantId })
        }
      />
    </div>
  );
}
