"use client";

// product_size's browser code, loaded only on a page that shows it.
import dynamic from "next/dynamic";

export const ProductSizeWall = dynamic(() => import("./product_size.client").then((m) => m.ProductSizeWall));
