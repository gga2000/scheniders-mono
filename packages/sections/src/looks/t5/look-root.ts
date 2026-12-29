/** Any store in one of the t5 looks, and in one of them alone. */
export const T5_ROOT = "[data-store-root]:has(.t5-head)";
export const rootOf = (look: string) => `[data-store-root]:has(.t5-head[data-look=${look}])`;
