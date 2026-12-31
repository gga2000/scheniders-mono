"use client";

import Image from "next/image";
import { useCallback, useRef, useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { isCutOut } from "../cutout";
import { Money } from "../pick.client";
import { Lying } from "./lying";
import { GoldTitle } from "./title";
import { useSwing, type Way } from "./use-swing";

/** A piece to try on, and the photos the mirror shows it in. */
export interface Worn {
  id: string;
  name: string;
  href: string;
  price: number;
  image: string;
  photos: string[];
}

const SWING: Record<LocaleCode, string> = { ar: "اقلب المراية", en: "Swing the mirror", ku: "ئاوێنەکە بسووڕێنە" };

export function JewelMirrorClient({ pieces, title, cta, locale }: { pieces: Worn[]; title: string; cta: string; locale: LocaleCode }) {
  const mirror = useRef<HTMLButtonElement>(null);
  const disc = useRef<HTMLSpanElement>(null);
  const rim = useRef<HTMLElement>(null);
  const glint = useRef<HTMLElement>(null);
  const shadow = useRef<HTMLElement>(null);
  const views = pieces.flatMap((piece, of) => piece.photos.map((photo) => ({ photo, of })));
  const [on, setOn] = useState(0);
  const count = views.length;
  const step = useCallback((way: Way) => setOn((i) => (i + way + count) % count), [count]);
  const throwOver = useSwing({ mirror, disc, rim, glint, shadow }, step);
  const view = views[on] ?? views[0];
  const piece = pieces[view.of];

  return (
    <section
      data-jewel-mirror={pieces.length}
      aria-label={title || undefined}
      className={cn("t1l-mirror font-bk-body", readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]")}
    >
      <i aria-hidden="true" className="t1l-counter" />
      {title && <GoldTitle title={title} className="t1l-mirror-title" />}
      <div className="t1l-stand">
        <i ref={shadow} aria-hidden="true" className="t1l-turn-shade" />
        <i aria-hidden="true" className="t1l-foot-shade" />
        <i aria-hidden="true" className="t1l-foot" />
        <button ref={mirror} type="button" aria-label={`${SWING[locale]}: ${piece.name}`} className="t1l-swing">
          <i ref={rim} aria-hidden="true" className="t1l-edge" />
          <span ref={disc} className="t1l-disc">
            <i aria-hidden="true" className="t1l-fork" />
            {views.map((v, i) => (
              <span key={v.photo} data-on={i === on || undefined} data-cut={isCutOut(v.photo) || undefined} className="t1l-view">
                <Image
                  src={v.photo}
                  alt={i === on ? pieces[v.of].name : ""}
                  fill
                  draggable={false}
                  fetchPriority={i === 0 ? undefined : "low"}
                  sizes="(min-width: 1024px) 34vw, 80vw"
                  unoptimized={!isOptimizableImageHost(v.photo)}
                />
              </span>
            ))}
            <span aria-hidden="true" className="t1l-shine">
              <i ref={glint} />
            </span>
            <i aria-hidden="true" className="t1l-ring" />
          </span>
        </button>
      </div>
      {pieces.length > 1 && (
        <ul className="t1l-laid">
          {pieces.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                aria-label={p.name}
                aria-pressed={i === view.of}
                onClick={() => i !== view.of && throwOver(i > view.of ? 1 : -1, () => setOn(i))}
              >
                <Lying name={p.name} image={p.image} sizes="(min-width: 1024px) 9vw, 20vw" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="t1l-worn">
        <div aria-live="polite">
          <div key={piece.id} className="t1l-who">
            <p className="t1l-name font-bk-display">{piece.name}</p>
            <Money amount={piece.price} locale={locale} className="t1l-price" />
          </div>
        </div>
        <StoreLink href={piece.href} className="t1l-go">
          {cta}
        </StoreLink>
      </div>
    </section>
  );
}
