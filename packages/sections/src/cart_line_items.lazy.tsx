"use client";

// cart_line_items's browser code, loaded only on a page that shows it: the store
// routes reach every section through the registry, so a static import here
// would put this code in every page's first download. Tests import the
// .client module itself (vitest alias).
import dynamic from "next/dynamic";

export const CartLineItemsRender = dynamic(() => import("./cart_line_items.client").then((m) => m.CartLineItemsRender));
