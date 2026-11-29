// Section browser halves are reached through `<name>.lazy.tsx`
// (next/dynamic), so a store page downloads only the sections it shows. A
// synchronous test render cannot wait for a dynamic import, so every test
// config that renders sections resolves a `.lazy` module to the `.client`
// module it wraps.
export const sectionsLazyAlias = {
  find: /^(\.{1,2}\/.+)\.lazy$/,
  replacement: "$1.client",
};
