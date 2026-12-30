"use client";

import { memo, useRef, useState } from "react";
import Image from "next/image";
import type { LocaleCode } from "@scheniders/shared";
import { Fit } from "../../../helpers/fit";
import { isOptimizableImageHost } from "../../../helpers/image";
import { readsRtl } from "../../../helpers/reading";
import { StoreLink } from "../../../helpers/store-context";
import { cn } from "../../../helpers/utils";
import { InFront } from "../front.client";
import type { Piece } from "../piece";
import { LargeWords } from "../title";
import { Named } from "./named";
import { holdOf, sizesAt } from "./spots";
import { useGoal } from "./use-goal";
import { pitchWord } from "./words";

/** Letters in a line of the title where it has the middle of the goal. */
const TITLE_LINE = 5;

/** A piece in the net: cut out of its photo, or on a board. */
const Good = memo(function Good({ piece, at, of }: { piece: Piece; at: number; of: number }) {
  const hold = holdOf(piece.image);
  return (
    <li className="t1k-good" data-hold={hold}>
      <StoreLink href={piece.href} aria-label={piece.name} draggable={false} className={cn("t1k-hung", !hold && "t1k-board")}>
        {piece.image ? (
          <Image
            src={piece.image}
            alt=""
            fill
            sizes={sizesAt(at, of)}
            draggable={false}
            loading="eager"
            fetchPriority={at === 0 ? "high" : undefined}
            unoptimized={!isOptimizableImageHost(piece.image)}
          />
        ) : (
          <Named name={piece.name} />
        )}
      </StoreLink>
    </li>
  );
});

export function GoalShotClient({ pieces, title, goal, cta, locale }: { pieces: Piece[]; title: string; goal: string; cta: string; locale: LocaleCode }) {
  const open = useRef<HTMLElement>(null);
  const [on, setOn] = useState(0);
  useGoal(open, pieces.length, setOn);
  const front = pieces[on] ?? pieces[0];

  return (
    <section
      ref={open}
      data-goal-shot={pieces.length}
      aria-label={title || undefined}
      className={cn("t1k-open font-bk-body", readsRtl(locale) ? "[direction:rtl]" : "[direction:ltr]")}
    >
      <div data-goal="box" className="t1k-goal">
        {title && <LargeWords look="t1k" shortLine={TITLE_LINE} as="h1" title={title} field="headline_i18n" className="t1k-title" />}
        <p aria-hidden="true" data-goal="shout" className="t1k-shout font-bk-display">
          <Fit text={goal} ghost />
        </p>
        {pieces.length > 1 && (
          <span aria-hidden="true" className="t1k-lights">
            {pieces.map((piece, i) => (
              <i key={piece.id} className="t1k-light" data-on={i === on || undefined} />
            ))}
          </span>
        )}
        <i aria-hidden="true" className="t1k-net" />
        <canvas aria-hidden="true" data-goal="net" className="t1k-cords" />
        <i aria-hidden="true" data-goal="frame" className="t1k-frame" />
        <ul data-goal="goods">
          {pieces.map((piece, i) => (
            <Good key={piece.id} piece={piece} at={i} of={pieces.length} />
          ))}
        </ul>
        <canvas aria-hidden="true" data-goal="ties" className="t1k-cords" />
      </div>
      <i aria-hidden="true" data-goal="shadow" className="t1k-ball-shadow" />
      <button type="button" data-goal="ball" aria-label={pitchWord("shoot", locale)} className="t1k-ball">
        <i />
      </button>
      <div className="t1k-buy">
        <InFront key={front.id} piece={front} cta={cta} look="t1k" locale={locale} />
      </div>
    </section>
  );
}
