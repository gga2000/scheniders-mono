"use client";

// The wall of tiles, and the row of filters over it. A filter changes which
// perfumes stand on the wall, and with them which tiles are the tall ones,
// so the wall is laid again in the browser: three tiles make a block of two
// columns, a tall one beside two small, and the tall one changes sides from
// block to block. Two left over stand side by side; one alone lies wide.

import { useState, type CSSProperties } from "react";
import { StoreLink } from "../../helpers/store-context";
import { Caption, Flag } from "./cards";
import { cropTo, type Perfume } from "./perfume";
import { COLUMN } from "./unit";

export interface WallTile {
  perfume: Perfume;
  /** The colour behind the photo. */
  ground: string;
  /** Where the notes end in the room photo; absent: the perfume's own photo, which fills the tile. */
  ends?: number;
  src: string;
  srcSet?: string;
}

export interface WallWords {
  all: string;
  men: string;
  women: string;
  unisex: string;
  upTo: string;
  mostOrdered: string;
  isNew: string;
}

type Filter = "all" | "men" | "women" | "unisex" | "sale";
type Shape = "small" | "tall" | "wide";

const SHAPES = {
  small: { w: 179, h: 244, foot: 60, sizes: "(min-width:430px) 197px, 46vw" },
  tall: { w: 179, h: 496, foot: 92, sizes: COLUMN },
  wide: { w: 366, h: 244, foot: 60, sizes: COLUMN },
} as const;

/** The shape of the tile at `index` of `count`. */
function shapeOf(index: number, count: number): Shape {
  const block = Math.floor(index / 3);
  const left = count - block * 3;
  if (left >= 3) return index % 3 === block % 2 ? "tall" : "small";
  return left === 1 ? "wide" : "small";
}

const u = (n: number) => `calc(${n.toFixed(1)}*var(--u))`;

function Tile({ tile, shape, words }: { tile: WallTile; shape: Shape; words: WallWords }) {
  const { perfume } = tile;
  const { w, h, foot, sizes } = SHAPES[shape];
  const crop = tile.ends === undefined ? null : cropTo(tile.ends, w, h, foot);
  return (
    <StoreLink
      href={perfume.href}
      className={shape === "tall" ? "rh-tile rh-tall" : shape === "wide" ? "rh-tile rh-wide" : "rh-tile"}
      style={{ "--wm": tile.ground } as CSSProperties}
      aria-label={perfume.name}
    >
      <img
        src={tile.src}
        srcSet={tile.srcSet}
        sizes={tile.srcSet ? sizes : undefined}
        alt=""
        loading="lazy"
        decoding="async"
        draggable={false}
        className={crop ? undefined : "rh-fill"}
        style={crop ? { width: u(crop.width), left: u(-crop.left), top: u(-crop.top) } : undefined}
      />
      {perfume.rank === 1 ? <Flag>{words.mostOrdered}</Flag> : perfume.isNew ? <Flag fresh>{words.isNew}</Flag> : null}
      <Caption perfume={perfume} showWas={shape === "tall"} />
    </StoreLink>
  );
}

export function Wall({ tiles, heading, count, words, rtl }: { tiles: WallTile[]; heading: string; count: string; words: WallWords; rtl: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const genders = (["men", "women", "unisex"] as const).filter((g) => tiles.some((t) => t.perfume.gender === g));
  const most = Math.max(0, ...tiles.map((t) => t.perfume.percent ?? 0));
  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: words.all },
    ...(genders.length > 1 ? genders.map((g) => ({ key: g, label: words[g] })) : []),
    ...(most > 0 ? [{ key: "sale" as const, label: `${words.upTo} ${most}%` }] : []),
  ];
  const shown = tiles.filter((t) => filter === "all" || (filter === "sale" ? t.perfume.percent !== null : t.perfume.gender === filter));
  const ar = rtl ? " rh-ar" : "";
  return (
    <section className="rh-wall">
      <div className={`rh-sec-top${ar}`}>
        <h2>{heading}</h2>
        <span>{count}</span>
      </div>
      {filters.length > 1 && (
        <div className={`rh-filters${ar}`} role="group" aria-label={heading}>
          {filters.map((f) => (
            <button key={f.key} type="button" className="rh-f" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
            </button>
          ))}
        </div>
      )}
      <div className={`rh-grid${ar}`}>
        {shown.map((tile, i) => (
          <Tile key={tile.perfume.id} tile={tile} shape={shapeOf(i, shown.length)} words={words} />
        ))}
      </div>
    </section>
  );
}
