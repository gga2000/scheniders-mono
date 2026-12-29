"use client";

import { useMemo, useState, type CSSProperties } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPrice, formatPriceParts } from "../../../helpers/format";
import { MaterialIcon } from "../../../helpers/primitives";
import { StoreLink } from "../../../helpers/store-context";
import { Price } from "../shell/price";
import { ProductPhoto } from "../shell/product-photo";
import type { ProductTile } from "../shell/product-tile";
import { t4String } from "../shell/strings";
import { useAddAll } from "../shell/use-add-all";
import { Title } from "../shell/title";
import { budgetRange, giftIdeas } from "./gift-ideas";

const STEP = 1000;

/** «هدية بكم؟»: the shopper slides to what they want to spend, and a gift of
 *  one to three things that fits it stands up. */
export function GiftBudgetClient({
  heading,
  items,
  start,
  locale,
}: {
  heading: string;
  items: ProductTile[];
  start: number;
  locale: LocaleCode;
}) {
  const { min, max } = useMemo(() => budgetRange(items.map((p) => p.price), STEP), [items]);
  const [budget, setBudget] = useState(Math.min(max, Math.max(min, start)));
  const [turn, setTurn] = useState(0);
  const [added, setAdded] = useState(false);
  const addAll = useAddAll();
  const ideas = useMemo(() => giftIdeas(items, budget), [items, budget]);
  const idea = ideas[turn % Math.max(1, ideas.length)];
  const money = formatPriceParts(budget, locale);

  const slide = (value: number) => {
    setBudget(value);
    setTurn(0);
    setAdded(false);
  };
  const buy = () => {
    if (!idea) return;
    addAll(idea.items.map((item) => ({ item, qty: 1 })));
    setAdded(true);
  };

  return (
    <div className="t4gb-in">
      <div className="t4gb-say">
        {heading && <Title text={heading} field="heading_i18n" />}
        <output className="t4gb-sum" style={{ "--chars": money.amount.length } as CSSProperties}>
          <bdi>
            {money.amount} <small>{money.currency}</small>
          </bdi>
        </output>
        <input
          type="range"
          min={min}
          max={max}
          step={STEP}
          value={budget}
          onChange={(e) => slide(Number(e.target.value))}
          aria-label={t4String("budget", locale)}
          aria-valuetext={formatPrice(budget, locale)}
        />
      </div>
      <ul className="t4gb-set" key={idea?.items.map((p) => p.id).join()}>
        {idea?.items.map((p, i) => (
          <li key={p.id} style={{ "--i": i } as CSSProperties}>
            <StoreLink href={p.href}>
              <span className="t4gb-shot">
                <ProductPhoto of={p} sizes="(max-width: 899px) 30vw, 16rem" />
              </span>
              <span className="t4gb-name">{p.name}</span>
              <Price price={p.price} locale={locale} />
            </StoreLink>
          </li>
        ))}
      </ul>
      <div className="t4gb-do">
        <button type="button" className="t4gb-go" onClick={buy} disabled={!idea}>
          <span aria-live="polite">{t4String(added ? "added_all" : "add_gift", locale)}</span>
          {idea && <bdi>{formatPrice(idea.total, locale)}</bdi>}
        </button>
        {ideas.length > 1 && (
          <button
            type="button"
            className="t4gb-next"
            onClick={() => {
              setTurn((n) => n + 1);
              setAdded(false);
            }}
          >
            <MaterialIcon name="cached" className="text-2xl" />
            {t4String("another_idea", locale)}
          </button>
        )}
      </div>
    </div>
  );
}
