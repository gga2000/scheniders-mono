"use client";

import { useState } from "react";
import type { LocaleCode } from "@scheniders/shared";
import { formatPrice } from "../../../helpers/format";
import { MaterialIcon } from "../../../helpers/primitives";
import { readsRtl } from "../../../helpers/reading";
import { cn } from "../../../helpers/utils";
import { LookStyle } from "../shell/look-style";
import { Photo } from "../shell/photo";
import { Price } from "../shell/price";
import { ProductPhoto } from "../shell/product-photo";
import { t4String } from "../shell/strings";
import { useAddAll } from "../shell/use-add-all";
import { Title } from "../shell/title";
import { DISH_BASKET_CSS } from "./dish-basket.styles";
import { canAdd, type Ingredient } from "./dishes";

export interface Dish {
  name: string;
  image: string;
  ingredients: Ingredient[];
}

/** «شنو نطبخ اليوم؟»: a dish rolls in, its things are ticked under it, the
 *  shopper unticks what the kitchen already has and takes the rest. */
export function DishBasketClient({
  heading,
  dishes,
  cloth,
  wideCloth,
  locale,
}: {
  heading: string;
  dishes: Dish[];
  cloth: string;
  wideCloth: string;
  locale: LocaleCode;
}) {
  const [at, setAt] = useState(0);
  // What the kitchen already has, by its word, so it stays unticked in
  // the next dish too.
  const [atHome, setAtHome] = useState<string[]>([]);
  const [added, setAdded] = useState(false);
  const addAll = useAddAll();
  const dish = dishes[at] ?? dishes[0];

  const buying = dish.ingredients.flatMap(({ word, item }) =>
    canAdd(item) && !atHome.includes(word) ? [{ item, qty: 1 }] : [],
  );
  const total = buying.reduce((sum, { item }) => sum + item.price, 0);

  const pick = (i: number) => {
    setAt(i);
    setAdded(false);
  };
  const toggle = (word: string) => {
    setAtHome((now) => (now.includes(word) ? now.filter((w) => w !== word) : [...now, word]));
    setAdded(false);
  };
  const buy = () => {
    addAll(buying);
    setAdded(true);
  };

  return (
    <section className={cn("t4di", readsRtl(locale) && "[direction:rtl]")}>
      <LookStyle id="dish-basket" css={DISH_BASKET_CSS} />
      {cloth && (
        <div className="t4di-cloth">
          <Photo src={cloth} alt="" sizes="(max-width: 899px) 100vw, 1px" className="t4di-tall object-cover" />
          <Photo src={wideCloth || cloth} alt="" sizes="(max-width: 899px) 1px, 100vw" className="t4di-wide object-cover" />
        </div>
      )}
      <div className="t4di-in">
        {heading && <Title text={heading} field="heading_i18n" />}
        {dishes.length > 1 && (
          <div className="t4di-tabs">
            {dishes.map((d, i) => (
              <button key={d.name} type="button" aria-pressed={i === at} onClick={() => pick(i)}>
                {d.name}
              </button>
            ))}
          </div>
        )}
        <div className="t4di-plate" key={dish.name}>
          {dish.image && <Photo src={dish.image} alt={dish.name} sizes="(max-width: 899px) 94vw, 43rem" className="object-contain" />}
        </div>
        <div className="t4di-list">
          {dishes.length === 1 && <h3>{dish.name}</h3>}
          <ul>
            {dish.ingredients.map(({ word, item }) => {
              const sold = canAdd(item);
              const home = atHome.includes(word);
              return (
                <li key={word}>
                  <button type="button" aria-pressed={sold && !home} disabled={!sold} onClick={() => toggle(word)}>
                    <i>{sold && !home && <MaterialIcon name="check" className="text-xl" />}</i>
                    <span className="t4di-thumb">{item && <ProductPhoto of={item} sizes="56px" />}</span>
                    <span className="t4di-name">{sold ? item.name : word}</span>
                    {sold ? (
                      home ? (
                        <small>{t4String("at_home", locale)}</small>
                      ) : (
                        <Price price={item.price} locale={locale} />
                      )
                    ) : (
                      <small>{t4String(item ? "sold_out" : "not_found", locale)}</small>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" className="t4di-go" onClick={buy} disabled={buying.length === 0}>
            <span aria-live="polite">{t4String(added ? "added_all" : "add_dish", locale)}</span>
            {buying.length > 0 && <bdi>{formatPrice(total, locale)}</bdi>}
          </button>
        </div>
      </div>
    </section>
  );
}
