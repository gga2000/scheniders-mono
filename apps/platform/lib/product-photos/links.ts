/** The photo page, opened where a product's new photos are asked for. It goes back to the product afterwards. */
export const makePhotosPath = (productId: string): string => `/products/photos?${new URLSearchParams({ step: "make", p: productId, from: "product" })}`;

/** The photo page, opened on whatever waits for a choice. */
export const READY_PHOTOS_PATH = "/products/photos?step=ready";

/** The notification that somebody's new photos are ready (public.tell_photos_ready). */
export const PHOTOS_READY = "product.photos_ready";
