import type { ReactNode } from "react";
import Image from "next/image";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { lineQuantityText, qtyLabel } from "@scheniders/shared/sell-unit";
import { Face } from "@scheniders/sections/group-basket/faces";
import { formatPrice } from "@scheniders/sections/helpers/format";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readingTextClass } from "@scheniders/sections/helpers/reading";
import { SOFT_RECEIPT } from "@scheniders/sections/helpers/soft-commerce";
import { StoreLink } from "@scheniders/sections/helpers/store-context";
import { cn } from "@scheniders/sections/helpers/utils";
import type { GroupPerson, GroupPiece } from "@/lib/group-basket";
import { gw } from "./group-strings";
import { Amount } from "./receipt";
import { S } from "./strings";

/** Who took what, and what each one owes. `changing`: the basket is open, so this phone's own part can still change. */
export function GroupPeople({ people, changing, locale }: { people: readonly GroupPerson[]; changing: boolean; locale: LocaleCode }) {
  return (
    <ul>
      {people.map((person, place) => (
        <PersonCard key={place} person={person} place={place} changing={changing && person.me} locale={locale} />
      ))}
    </ul>
  );
}

function PersonCard({ person: { name, me, pieces, sum }, place, changing, locale }: { person: GroupPerson; place: number; changing: boolean; locale: LocaleCode }) {
  const row = readingRowClass(locale);
  const side = readingTextClass(locale);
  const none = pieces.length === 0;
  const several = pieces.length > 1;
  const link = changing ? (
    <StoreLink
      href={none ? "/" : "/cart"}
      className="-my-2 inline-flex min-h-11 shrink-0 items-center rounded font-bk-body text-sm font-bold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
    >
      {gw(none ? "add" : "change", locale)}
    </StoreLink>
  ) : null;
  return (
    <li className={cn(SOFT_RECEIPT, "mt-2.5 px-4 pb-1 pt-3")}>
      <div className={cn("flex items-center justify-between gap-3", row)}>
        <div className={cn("flex min-w-0 items-center gap-2.5", row)}>
          <Face name={name} place={place} />
          <h2 className={cn("min-w-0 truncate font-bk-display text-[17px] font-bold", side)}>
            {name}
            {me ? <span className="font-bk-body text-[13px] font-normal text-bk-ink-soft"> {gw("you", locale)}</span> : null}
          </h2>
        </div>
        {sum > 0 ? <p className="shrink-0 whitespace-nowrap font-bk-display text-base font-bold tabular-nums"><bdi>{formatPrice(sum, locale)}</bdi></p> : null}
      </div>
      {none ? (
        <div className={cn("flex items-center justify-between gap-3 py-2.5 font-bk-body text-sm", row)}>
          <p className={cn("text-bk-ink-soft", side)}>{gw("nothing", locale)}</p>
          {link}
        </div>
      ) : (
        <ul>
          {pieces.map((piece, i) => (
            // With one piece the card's own sum is its price.
            <Piece key={i} piece={piece} end={several ? <PiecePrice piece={piece} locale={locale} /> : link} locale={locale} />
          ))}
        </ul>
      )}
      {several && link ? <p className={cn("pb-2", side)}>{link}</p> : null}
    </li>
  );
}

function PiecePrice({ piece: { price, quantity }, locale }: { piece: GroupPiece; locale: LocaleCode }) {
  return quantity === 0 ? null : (
    <p className="shrink-0 whitespace-nowrap font-bk-display text-[15px] font-bold tabular-nums">
      <Amount of={price * quantity} locale={locale} />
    </p>
  );
}

/** `end`: what stands at the far end of its row. */
function Piece({ piece, end, locale }: { piece: GroupPiece; end: ReactNode; locale: LocaleCode }) {
  const { title, variant, image, asked, quantity, unit, unit_step } = piece;
  const gone = quantity === 0;
  return (
    <li className={cn("flex items-center gap-3 py-2.5", readingRowClass(locale))}>
      <span className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-bk-surface-alt text-bk-ink-faint">
        {image ? <Image src={image} alt="" fill sizes="56px" className={cn("object-cover", gone && "opacity-45 grayscale")} /> : <MaterialIcon name="package_2" className="text-2xl" />}
      </span>
      <div className={cn("min-w-0 flex-1 font-bk-body text-[13px]", readingTextClass(locale))}>
        <p className={cn("text-pretty text-[15px] font-bold leading-snug", gone && "text-bk-ink-faint line-through")}>
          {title}
          {!gone && (quantity > 1 || unit) ? <>{" "}<bdi className="whitespace-nowrap tabular-nums">{lineQuantityText({ unit, unit_step, quantity }, locale === "en" ? "en" : "ar")}</bdi></> : null}
        </p>
        {variant ? <p className="text-bk-ink-soft">{variant}</p> : null}
        {quantity === asked ? null : (
          <p className="font-bold text-bk-danger">
            {gone ? resolveI18n(S.soldOut, locale) : resolveI18n(S.onlyLeft, locale).replace("{n}", () => qtyLabel({ sell_unit: unit, unit_step }, quantity, locale))}
          </p>
        )}
      </div>
      {end}
    </li>
  );
}
