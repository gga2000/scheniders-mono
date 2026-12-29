// The enamel of the kitchen shop: the blue and white plates that number the
// houses of a Baghdad street. A thin line runs inside the edge and light lies
// on the upper half. Prices, buttons and boxes are all such plates.

const CSS = `
.enamel{--plate:#0b3fc0;--line:#f4f7ff;background:linear-gradient(172deg,rgb(255 255 255/.24),rgb(255 255 255/.05) 46%,transparent 47%) var(--plate);color:var(--line);border-radius:.9rem;box-shadow:inset 0 0 0 3px var(--plate),inset 0 0 0 5px var(--line),0 .5rem 1.1rem rgb(0 14 80/.32)}
.enamel-white{--plate:#f4f7ff;--line:#0b3fc0;background:var(--plate)}
`;

/** Goes with every part that has a plate in it; it is written once a page. */
export const EnamelStyle = () => (
  <style href="bk-enamel" precedence="bk-sections">{CSS}</style>
);
