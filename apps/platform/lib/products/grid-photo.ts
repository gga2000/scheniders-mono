/** How a product card in the grid asks for its photo. The loading page asks the same way, so the picture is downloaded once. */
export const GRID_PHOTO = { sizes: "(min-width: 1280px) 20vw, (min-width: 768px) 33vw, 50vw", quality: 70 } as const;
