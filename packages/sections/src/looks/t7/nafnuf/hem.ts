// The hem: a skirt's edge seen from the front, drawn once as a repeating
// wave and used wherever something in this look ends at the bottom.

const wave = (d: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 20' preserveAspectRatio='none'><path d='${d}'/></svg>`)}")`;

/** Hangs down: full at the top, scalloped at the foot. */
export const HEM_DOWN = wave("M0 0H60V16.9C57.5 18.1 55 18.4 52.5 17.2C50 16 47.5 13.2 45 10.7C42.5 8.2 40 6.1 37.5 5.6C35 5.1 32.5 6 30 7.3C27.5 8.5 25 9.9 22.5 10.4C20 11 17.5 10.7 15 10.7C12.5 10.7 10 11.1 7.5 12.4C5 13.6 2.5 15.6 0 16.9Z");
/** Stands up: the same edge, for what begins under a hem. */
export const HEM_UP = wave("M0 20H60V3.1C57.5 1.9 55 1.6 52.5 2.8C50 4 47.5 6.8 45 9.3C42.5 11.8 40 13.9 37.5 14.4C35 14.9 32.5 14 30 12.7C27.5 11.5 25 10.1 22.5 9.6C20 9 17.5 9.3 15 9.3C12.5 9.3 10 8.9 7.5 7.6C5 6.4 2.5 4.4 0 3.1Z");

/** Cuts a box's foot to the hem; `--hem` moves it sideways. */
export const hemMask = (wide: string, deep: string) =>
  `-webkit-mask:linear-gradient(#000 0 0) 0 0/100% calc(100% - ${deep} + 2px) no-repeat,${HEM_DOWN} var(--hem,0) 100%/${wide} ${deep} repeat-x;mask:linear-gradient(#000 0 0) 0 0/100% calc(100% - ${deep} + 2px) no-repeat,${HEM_DOWN} var(--hem,0) 100%/${wide} ${deep} repeat-x`;
