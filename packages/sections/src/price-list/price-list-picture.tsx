import type { CSSProperties } from "react";
import { groupPriceList, type PriceListEntry } from "@scheniders/shared";
import { readsRtl } from "../helpers/reading";
import { entryDetail, EntryLetter, EntryPrice, shopNameSize, type PriceListSheet } from "./parts";
import { priceListString } from "./strings";

interface Props extends PriceListSheet {
  /** The link as a QR code, an SVG of black squares. */
  qr: string;
}

/** How «الملصق» lays out one to eight products: tiles in each row, and the rows' heights. */
const POSTER_ROWS: Record<number, { rows: number[]; heights: string }> = {
  1: { rows: [1], heights: "1fr" },
  2: { rows: [1, 1], heights: "1fr 1fr" },
  3: { rows: [1, 2], heights: "1.5fr 1fr" },
  4: { rows: [1, 3], heights: "1.2fr 1fr" },
  5: { rows: [1, 2, 2], heights: "1.7fr 1fr 1fr" },
  6: { rows: [1, 2, 3], heights: "1.5fr 1fr 1.25fr" },
  7: { rows: [1, 3, 3], heights: "1.25fr 1fr 1fr" },
  8: { rows: [1, 2, 2, 3], heights: "392fr 196fr 196fr 325fr" },
};

/** Letters of a name a poster tile has room for. The low, wide tile has one line for it once there is a line under it. */
const tileLetters = (span: number, detail: string): number => (span === 3 && detail ? 18 : 25);

/** Letters one line of a poster tile holds: a longer name takes a second one, and the photo gives it the room. */
const TILE_LINE = 14;

/** A name cut after a whole word: a picture has no way to read the rest. */
function shortName(name: string, letters: number): string {
  if (name.length <= letters) return name;
  const cut = name.slice(0, letters);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), letters / 2)).trimEnd()}…`;
}

/** The menu's air above and below a row, so few products fill the page as many do. */
function menuAir(rows: number, headings: number): number {
  const ROOM = 860;
  const HEADING = 94;
  const ROW = 68;
  return Math.round(Math.min(30, Math.max(10, ((ROOM - headings * HEADING) / rows - ROW) / 2)));
}

/** Windows in a row. Each takes two of the grid's columns, so a short last row can sit in the middle. */
const columnsFor = (count: number) => (count === 1 ? 1 : count <= 4 ? 2 : count <= 6 ? 3 : 4);

/**
 * One picture of the list, 1080 x 1350: up to eight products, the day its
 * prices were taken and the code that opens the list as it is now.
 */
export function PriceListPicture({ look, kind, locale, shop, day, entries, fontClass, qr }: Props) {
  const dated = priceListString(kind === "wholesale" ? "wholesaleDated" : "dated", locale, { day });
  const top = (
    <>
      {shop.logo && <Img className="pl-logo" src={shop.logo} />}
      <h1 className="pl-shop">{shop.name}</h1>
    </>
  );
  const code = <div className="pl-qr" dangerouslySetInnerHTML={{ __html: qr }} />;
  const scan = priceListString("scan", locale);
  const layout = POSTER_ROWS[entries.length] ?? POSTER_ROWS[8];
  const columns = columnsFor(entries.length);
  const leftOver = entries.length % columns;
  const groups = groupPriceList(entries);
  // Room for three names at most: more groups than that read as one list.
  const named = groups.length > 1 && groups.length <= 3;
  const spans = layout.rows.flatMap((count) => Array<number>(count).fill(6 / count));

  return (
    <div
      className={`pl pl-pic pl-${look} ${fontClass}`}
      data-reading={readsRtl(locale) ? "rtl" : "ltr"}
      style={{
        ...shopNameSize(shop.name, { menu: 118, shanasheel: 144, poster: 84 }[look], { menu: 580, shanasheel: 960, poster: 470 }[look]),
        "--pl-cols": columns,
        "--pl-rows": layout.heights,
        "--pl-air": `${menuAir(entries.length, named ? groups.length : 0)}px`,
      } as CSSProperties}
    >
      {look === "menu" && (
        <>
          <div className="pl-in">
            <div className="pl-top">{top}</div>
            <div className="pl-sub">{dated}<i /></div>
            {groups.map((group) => (
              <section key={group.category ?? ""}>
                {named && group.category && <h2 className="pl-group">{group.category}</h2>}
                {group.entries.map((entry) => (
                  <div key={entry.id} className="pl-row">
                    <span className="pl-name">{entry.name}</span>
                    <span className="pl-detail">{entryDetail(entry, locale)}</span>
                    <i />
                    <EntryPrice entry={entry} locale={locale} />
                  </div>
                ))}
              </section>
            ))}
            <div className="pl-foot">{code}{scan}</div>
          </div>
          <div className="pl-side">
            {entries.flatMap((entry) => entry.image ?? []).slice(0, 3).map((src) => <Img key={src} src={src} />)}
          </div>
        </>
      )}
      {look === "shanasheel" && (
        <>
          <div className="pl-top">{top}<p className="pl-sub">{dated}</p></div>
          <div className="pl-grid">
            {entries.map((entry, i) => (
              <div key={entry.id} className="pl-item" style={{ gridColumn: `${leftOver > 0 && i === entries.length - leftOver ? 1 + columns - leftOver : "auto"} / span 2` }}>
                <div className="pl-arch">
                  <span className="pl-link"><Photo entry={entry} /></span>
                  <EntryPrice entry={entry} locale={locale} />
                </div>
                <span className="pl-name">{entry.name}</span>
                <span className="pl-detail">{entryDetail(entry, locale)}</span>
              </div>
            ))}
          </div>
          <div className="pl-foot">{code}{scan}</div>
        </>
      )}
      {look === "poster" && (
        <>
          <div className="pl-top">{top}<p className="pl-sub">{dated}</p>{code}</div>
          <div className="pl-grid">
            {entries.map((entry, i) => (
              <div key={entry.id} className="pl-tile" data-span={spans[i]} data-long={entry.name.length > TILE_LINE ? "" : undefined}>
                <span className="pl-round"><Photo entry={entry} /></span>
                <span className="pl-name">{shortName(entry.name, tileLetters(spans[i], entryDetail(entry, locale)))}</span>
                <span className="pl-detail">{entryDetail(entry, locale)}</span>
                <EntryPrice entry={entry} locale={locale} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Photo({ entry }: { entry: PriceListEntry }) {
  return entry.image ? <Img src={entry.image} /> : <EntryLetter name={entry.name} />;
}

/** A plain image: next/image would swap its source, and the file is made from what is in the page. */
function Img({ src, className }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- it is turned into a file, not a page
  return <img src={src} alt="" className={className} />;
}
