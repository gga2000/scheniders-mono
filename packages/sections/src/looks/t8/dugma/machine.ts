// The vending machine's own sums: what stands in which compartment, what
// comes forward when one is emptied, and where everything is in the photo.

/** A compartment and its button carry the same code. */
export const CODES = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"] as const;

/** The product each compartment starts with. A phone's machine has the first
 *  two of each row, and the shop's first four stand there. */
const START = [0, 1, 4, 5, 2, 3, 6, 7] as const;
export const onPhone = (slot: number) => slot % 4 < 2;

/** A shop with fewer products than compartments fills the rest with them again. */
export const stock = (count: number): number[] => START.map((i) => i % count);

/** What moves forward after a compartment is emptied: the next product that
 *  is not on show already, or simply the next one in a small shop. */
export function refill(slots: readonly number[], emptied: number, shown: readonly number[], next: number, count: number): { slots: number[]; next: number } {
  const others = new Set(shown.filter((s) => s !== emptied).map((s) => slots[s]));
  let pick = next % count;
  for (let tries = 0; tries < count && others.has(pick); tries += 1) pick = (pick + 1) % count;
  return { slots: slots.map((p, s) => (s === emptied ? pick : p)), next: (pick + 1) % count };
}

/** Where things are, in parts of the photo's width: the middle of each
 *  compartment's floor, where its product lies once it has fallen, and the
 *  middle of its button. */
interface Plan {
  columns: number[];
  lies: number[];
  floors: number[];
  keys: number[];
  rows: number[];
}
const PHONE: Plan = { columns: [0.396, 0.604], lies: [0.356, 0.644], floors: [0.469, 0.698], keys: [0.613, 0.68], rows: [0.759, 0.816] };
const WIDE: Plan = { columns: [0.242, 0.347, 0.451, 0.552], lies: [0.242, 0.347, 0.451, 0.552], floors: [0.1954, 0.315], keys: [0.6526, 0.6874, 0.7223, 0.7577], rows: [0.2777, 0.3143] };

/** One compartment's places. Its product's words lie beside the fallen box,
 *  on the side with more room, up to the tray's wall. */
const spot = (m: Plan, slot: number) => {
  const column = slot % 4;
  const row = slot < 4 ? 0 : 1;
  const wall = { from: "calc(var(--w)*(var(--trayx) + .02))", to: "calc(var(--w)*(1 - var(--trayx) - var(--trayw) + .02))" };
  const sides = column < m.columns.length / 2 ? `--from:calc(var(--w)*(var(--tx) + var(--half) + .016));--to:${wall.to};--push:0px` : `--from:${wall.from};--to:calc(var(--w)*(1 - var(--tx) + var(--half) + .016));--push:auto`;
  return `.at-${slot}{--x:${m.columns[column]};--tx:${m.lies[column]};--y:${m.floors[row]};--kx:${m.keys[column]};--ky:${m.rows[row]};${sides}}`;
};

export const PLACES = `${CODES.flatMap((_, s) => (onPhone(s) ? [spot(PHONE, s)] : [])).join("\n")}
@media (min-width:1024px){${CODES.map((_, s) => spot(WIDE, s)).join("\n")}}`;
