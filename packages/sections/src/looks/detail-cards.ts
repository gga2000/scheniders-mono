// The looks whose product card says something from the product's own details
// (a car store's card: which cars the part fits; a phone store's large tile:
// battery, storage, screen), so the page must load them.
// Kept apart from the drawings in ./index, which the store editor never
// downloads; _detail-cards.test.tsx draws every card and checks this list.
export const LOOKS_WITH_DETAILS_ON_CARDS: ReadonlySet<string> = new Set(["t2_livery", "t2_volt"]);
