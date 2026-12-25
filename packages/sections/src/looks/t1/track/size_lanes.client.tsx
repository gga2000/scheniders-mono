"use client";

import Image from "next/image";
import { useId, useState, type CSSProperties } from "react";
import { pixelContentsFromItems, type CartItem, type LocaleCode } from "@scheniders/shared";
import { useCart } from "../../../helpers/cart-store";
import { isOptimizableImageHost } from "../../../helpers/image";
import { trackPixel } from "../../../helpers/pixels";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { isCutOut } from "../cutout";
import { takeLane, useTakenLanes } from "./lane-memory";
import { LANES_CSS } from "./size_lanes.css";
import { pieces, trackString } from "./strings";

export interface LaneProduct {
  id: string;
  href: string;
  name: string;
  price: string;
  image: string | null;
  /** The cart line this lane's button adds; null when something is still to pick. */
  line: CartItem | null;
  pick: "colour" | "size" | null;
  /** Drawn only where the lane itself is not a size. */
  sizes: { label: string; available: boolean }[];
}

export interface LaneRow {
  key: string;
  label: string;
  count: number;
  products: LaneProduct[];
}

/** Painted size class: the longer the word on the lane, the smaller. */
function paint(label: string): "1" | "2" | "3" | "4" | "word" {
  if (/[\u0600-\u06ff]/.test(label) || label.length > 5) return "word";
  return label.length <= 1 ? "1" : label.length === 2 ? "2" : label.length === 3 ? "3" : "4";
}

function AddButton({ product, locale }: { product: LaneProduct; locale: LocaleCode }) {
  const addItem = useCart((s) => s.addItem);
  const [added, setAdded] = useState(false);
  const line = product.line;
  if (!line) {
    return (
      <StoreLink href={product.href} className="tk-buy">
        {trackString(product.pick === "colour" ? "choose_colour" : "choose_size", locale)}
      </StoreLink>
    );
  }
  return (
    <button
      type="button"
      data-lane-add
      className="tk-buy"
      onClick={() => {
        addItem(line);
        trackPixel("AddToCart", pixelContentsFromItems([{ product_id: line.product_id, price: line.price, quantity: 1 }]));
        setAdded(true);
      }}
    >
      {added && <MaterialIcon name="check" className="text-xl" />}
      <span aria-live="polite">{trackString(added ? "added" : "add", locale)}</span>
    </button>
  );
}

function Runner({
  product,
  locale,
  order,
  lead,
  open,
  sizes,
}: {
  product: LaneProduct;
  locale: LocaleCode;
  /** Place from the start line, for the sprint's stagger. */
  order: number;
  lead: boolean;
  open: boolean;
  sizes: string;
}) {
  return (
    <li className="tk-item" style={{ "--i": order } as CSSProperties}>
      <div className="tk-piece">
        <StoreLink href={product.href} className="tk-photo" data-cut={isCutOut(product.image) || undefined} aria-label={product.name}>
          {product.image && (
            <Image
              src={product.image}
              alt=""
              fill
              priority={lead}
              loading={lead ? undefined : "lazy"}
              sizes={sizes}
              unoptimized={!isOptimizableImageHost(product.image)}
              className="object-cover"
            />
          )}
        </StoreLink>
        <div className="tk-info">
          <StoreLink href={product.href} className="tk-name" tabIndex={-1} data-i18n-field>
            {product.name}
          </StoreLink>
          <bdi className="tk-price">{product.price}</bdi>
          {product.sizes.length > 0 && (
            <ul className="tk-sizes" aria-label={trackString("sizes", locale)}>
              {product.sizes.map((s) => (
                <li key={s.label} data-tk-size={s.label} data-tk-stock={s.available ? "in" : "out"}>
                  <bdi>{s.label}</bdi>
                  {!s.available && <span className="sr-only"> {trackString("size_out", locale)}</span>}
                </li>
              ))}
            </ul>
          )}
          {open && <AddButton product={product} locale={locale} />}
        </div>
      </div>
    </li>
  );
}

export function SizeLanesClient({
  tenantId,
  locale,
  mode,
  lanes,
  first,
  heading,
  sub,
  note,
}: {
  tenantId: string;
  locale: LocaleCode;
  mode: "sizes" | "categories" | "plain" | "solo";
  lanes: LaneRow[];
  first: string[];
  heading: string;
  sub: string;
  note: string;
}) {
  const id = useId();
  const taken = useTakenLanes(tenantId);
  const remembered = mode === "sizes" && taken.last ? (taken[taken.last] ?? null) : null;
  // Until the shopper taps one, the lane they took last time is the open
  // one; on a first visit the first lane, so big pieces greet them.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [all, setAll] = useState(false);
  const openKey = chosen === undefined ? (lanes.find((l) => l.label === remembered)?.key ?? lanes.find((l) => first.includes(l.key))?.key ?? null) : chosen;

  const solo = mode === "solo";
  const everything = all || (openKey !== null && !first.includes(openKey));
  const shown = everything ? lanes : lanes.filter((l) => first.includes(l.key));
  const rest = everything ? [] : lanes.filter((l) => !first.includes(l.key));
  const anyOpen = !solo && shown.some((l) => l.key === openKey);

  const toggle = (lane: LaneRow) => {
    if (openKey === lane.key) {
      setChosen(null);
      return;
    }
    setChosen(lane.key);
    if (mode === "sizes") takeLane(tenantId, lane.label);
  };

  const rows = shown.map((l) => (solo ? "auto" : !anyOpen ? "var(--tk-lane)" : l.key === openKey ? "var(--tk-open)" : "var(--tk-stripe)"));

  return (
    <section data-size-lanes={mode} data-any-open={anyOpen || undefined} data-rtl={readsRtl(locale) || undefined} className={cn("tk-lanes", readsRtl(locale) && "[direction:rtl]")}>
      <style href="bk-size-lanes" precedence="bk-sections">
        {LANES_CSS}
      </style>
      {(heading || sub) && (
        <header className="tk-head">
          {heading && (
            <h1 data-i18n-field="heading_i18n" className="tk-title">
              {heading}
            </h1>
          )}
          {sub && (
            <p data-i18n-field="sub_i18n" className="tk-sub">
              {sub}
            </p>
          )}
        </header>
      )}
      <ol
        className="tk-track"
        style={
          {
            "--n": shown.length,
            gridTemplateRows: rows.join(" "),
          } as CSSProperties
        }
      >
        {shown.map((lane, row) => {
          const open = solo || lane.key === openKey;
          const mine = mode === "sizes" && (taken.number === lane.label || taken.letter === lane.label);
          const listId = `${id}-${lane.key}`;
          const face = (
            <>
              <bdi className="tk-digit" data-paint={paint(lane.label)}>
                {lane.label}
              </bdi>
              {!solo && open && (
                <span className="tk-num-foot">
                  <span>{mine ? trackString("your_lane", locale) : pieces(lane.count, locale)}</span>
                  <MaterialIcon name="close" className="text-2xl" />
                </span>
              )}
            </>
          );
          return (
            <li
              key={lane.key}
              className="tk-lane"
              data-open={open || undefined}
              data-mine={mine || undefined}
              style={{ "--row": row } as CSSProperties}
            >
              {solo ? (
                <div className="tk-num" aria-hidden="true">
                  {face}
                </div>
              ) : (
                <button
                  type="button"
                  className="tk-num"
                  aria-expanded={open}
                  aria-controls={listId}
                  aria-label={`${trackString(open ? "close_lane" : "take_lane", locale, { label: lane.label })}، ${pieces(lane.count, locale)}`}
                  onClick={() => toggle(lane)}
                >
                  {face}
                </button>
              )}
              <ul id={listId} className="tk-run" aria-label={mode === "sizes" ? `${trackString("size", locale)} ${lane.label}` : lane.label}>
                {lane.products.map((p, i) => (
                  <Runner
                    key={p.id}
                    product={p}
                    locale={locale}
                    order={i}
                    lead={row === 0 && i === 0}
                    open={open}
                    sizes={solo || lane.products.length < 3 ? "(min-width: 1024px) 480px, 75vw" : "(min-width: 1024px) 400px, 60vw"}
                  />
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
      {rest.length > 0 && (
        <button type="button" className="tk-rest" data-lanes-rest onClick={() => setAll(true)}>
          <span className="tk-rest-word">{trackString(mode === "sizes" ? "more_sizes" : "more_lanes", locale)}</span>
          <span className="tk-rest-list">
            {rest.map((l) => (
              <bdi key={l.key}>{l.label}</bdi>
            ))}
          </span>
          <MaterialIcon name="expand_more" className="text-2xl" />
        </button>
      )}
      {note && (
        <p data-i18n-field="note_i18n" className="tk-note">
          {note}
        </p>
      )}
    </section>
  );
}
