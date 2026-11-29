"use client";

// product_reviews's browser code, loaded only on a page that shows it: the store
// routes reach every section through the registry, so a static import here
// would put this code in every page's first download. Tests import the
// .client module itself (vitest alias).
import dynamic from "next/dynamic";

export const ProductReviewsRender = dynamic(() => import("./product_reviews.client").then((m) => m.ProductReviewsRender));
