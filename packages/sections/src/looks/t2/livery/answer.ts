// Where the parts that fit the shopper's car stand. The top of the shop names
// them, the surest first, and the shelf that has them all hands their cards
// over: they are the wall under the plate, and no part stands on the page
// twice. A larger shop answers with parts its shelf does not have. There the
// shelf keeps its cards, and only puts the ones that fit first.

import { create } from "zustand";

interface Shelf {
  /** Its products, in the shop's own order. */
  ids: readonly string[];
  /** Its grid's classes: the wall under the plate is laid the same way. */
  className: string;
}

interface CarAnswer {
  /** The shelves of this page, by their own id. */
  shelves: Readonly<Record<string, Shelf>>;
  /** What fits, by product id; empty while no car is written. */
  fits: readonly string[];
  /** The shelf whose cards are asked for, and where they go. */
  from: string | null;
  wall: HTMLElement | null;
}

export const useCarAnswer = create<CarAnswer>(() => ({ shelves: {}, fits: [], from: null, wall: null }));

/** A shelf joins the page; what it returns takes it away again. */
export function joinShelf(id: string, shelf: Shelf): () => void {
  useCarAnswer.setState(({ shelves }) => ({ shelves: { ...shelves, [id]: shelf } }));
  return () => useCarAnswer.setState(({ shelves }) => ({ shelves: Object.fromEntries(Object.entries(shelves).filter(([key]) => key !== id)) }));
}

/** The ref of the wall under the plate. */
export const answerWall = (wall: HTMLElement | null): void => useCarAnswer.setState({ wall });
