"use client";

import { useCallback, useMemo, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { chromeString } from "../../../helpers/chrome-strings";
import { SheetDialog } from "../../../helpers/bottom-sheet";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { focusVariantPicker } from "../../../helpers/variant-store";
import { rememberSize, useMySize } from "../../t7/my-size";
import { Money, PickStyle } from "../pick.client";
import { Bay } from "./bay";
import type { Length } from "./lengths";
import { headAt, PHOTO_HIGH } from "./row-height";
import { RailTitle } from "./title";
import { useRow } from "./use-row";
import { railWord } from "./words";

/** A piece that can be bought, and the lengths it comes in by their place. */
export interface Fitting {
  id: string;
  href: string;
  name: string;
  price: number;
  image: string;
  at: number[];
}

interface LengthGuideProps {
  title: string;
  body: string;
  /** The row, the shortest first. */
  lengths: Length[];
  pieces: Fitting[];
  /** The product of the page it stands on, and the lengths it is there in. */
  own: { id: string; there: number[] } | null;
  tenantId: string;
  locale: LocaleCode;
}

/** The row itself, or its shadow on the wall behind it. */
function Women({ lengths, on }: { lengths: Length[]; on?: number }) {
  return (
    <ul aria-hidden="true" data-shade={on === undefined || undefined} className="t1r-women">
      {lengths.map((l, i) => (
        <li key={l.size} data-woman={i} data-on={i === on || undefined} style={{ "--i": i, "--k": l.scale } as CSSProperties}>
          <Image src={`/looks/t1/rail-woman-${l.woman}.webp`} alt="" width={l.wide} height={PHOTO_HIGH} sizes="(min-width:1024px) 17vw, 46vw" draggable={false} />
        </li>
      ))}
    </ul>
  );
}

/** The bar that rests on her head: a collar that runs on the rail, a rod
 *  through it, and a paper tag that says how tall she is. */
function Gauge({ length, shade, locale }: { length: Length; shade?: boolean; locale: LocaleCode }) {
  return (
    <span aria-hidden="true" data-shade={shade} className="t1r-gauge">
      <i className="t1r-collar" />
      <span className="t1r-tube">
        <span className="t1r-fall">
          <i className="t1r-pole" />
          <i className="t1r-plate" />
          {length.tall && (
            <span className="t1r-cm font-bk-display">
              <bdi>{length.tall.join("-")}</bdi>
              <small>{railWord("cm", locale)}</small>
            </span>
          )}
        </span>
      </span>
    </span>
  );
}

export function LengthGuideClient({ title, body, lengths, pieces, own, tenantId, locale }: LengthGuideProps) {
  const scene = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(0);
  const [open, setOpen] = useState(false);
  const known = useMySize(tenantId);
  const before = lengths.findIndex((l) => l.size === known);
  const scales = useMemo(() => lengths.map((l) => l.scale), [lengths]);
  const rtl = readsRtl(locale);
  const last = lengths.length - 1;
  const keep = useCallback((at: number) => rememberSize(tenantId, lengths[at].size), [tenantId, lengths]);
  useRow(scene, { scales, first: before < 0 ? Math.floor(last / 2) : before, rtl }, setOn, keep);

  const mine = pieces.filter((p) => p.at.includes(on));
  const here = own?.there.includes(on) ?? false;
  const { size, cm, tall } = lengths[on];
  const side = rtl ? "[direction:rtl]" : "[direction:ltr]";
  return (
    <section data-length-guide={lengths.length} aria-label={title || undefined} className={cn("t1r-stand font-bk-body", side)}>
      <div className="t1r-ask">
        {title && <RailTitle title={title} field="heading_i18n" />}
        {body && (
          <p data-i18n-field="body_i18n" className="t1r-how">
            {body}
          </p>
        )}
      </div>
      <div
        ref={scene}
        role="slider"
        tabIndex={0}
        aria-label={railWord("yours", locale)}
        aria-valuemin={1}
        aria-valuemax={lengths.length}
        aria-valuenow={on + 1}
        aria-valuetext={tall ? `${size}, ${tall.join("-")} ${railWord("cm", locale)}` : size}
        className="t1r-yard"
      >
        <div data-set className="t1r-set" style={{ "--n": lengths.length, "--steps": Math.max(1, last), "--side": rtl ? -1 : 1, "--at": 0, "--head": headAt(0, scales).toFixed(4) } as CSSProperties}>
          <i data-way className="t1r-way" />
          <span aria-hidden="true" className="t1r-rod">
            <i data-end={rtl ? "left" : "right"} />
          </span>
          <Women lengths={lengths} />
          <Gauge length={lengths[on]} shade locale={locale} />
          <Women lengths={lengths} on={on} />
          <Gauge length={lengths[on]} locale={locale} />
        </div>
      </div>
      <div className="t1r-ans">
        <p data-long={size.length > 3 || undefined} className="t1r-size font-bk-display">
          <bdi key={size}>{size}</bdi>
        </p>
        <p className="t1r-told">
          <b>{railWord("yours", locale)}</b>
          {own && !here ? <span>{railWord("not_here", locale)}</span> : cm > 0 && <span>{railWord("length", locale, cm)}</span>}
        </p>
        {here && own ? (
          <button type="button" onClick={() => focusVariantPicker(own.id)} className="t1r-go">
            {railWord("pick_it", locale)}
          </button>
        ) : mine.length > 0 ? (
          <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className="t1r-go">
            {railWord(own ? "others" : "see", locale)}
          </button>
        ) : (
          <StoreLink href="/products" className="t1r-go">
            {railWord("all", locale)}
          </StoreLink>
        )}
      </div>
      <SheetDialog open={open} onClose={() => setOpen(false)} title={railWord("size", locale, size)} closeLabel={chromeString("close", locale)} locale={locale} className="t1-sheet">
        <PickStyle />
        {open && (
          <ul data-rtl={rtl || undefined} className={cn("t1r-mine font-bk-body", side)}>
            {mine.map((p) => (
              <li key={p.id}>
                <StoreLink href={p.href}>
                  <Bay name={p.name} image={p.image} room={[50, 16]} />
                  <span data-i18n-field className="t1r-mine-name">
                    {p.name}
                  </span>
                  <Money amount={p.price} locale={locale} className="t1r-mine-price font-bk-display" />
                </StoreLink>
              </li>
            ))}
          </ul>
        )}
      </SheetDialog>
    </section>
  );
}
