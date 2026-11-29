"use client";

// pdp_variants's "axes" picker, loaded only on a product page that shows it:
// the store routes reach every section through the registry, so a static
// import here would put this code in every page's first download. Tests
// import the .client module itself (vitest alias).
import dynamic from "next/dynamic";

export const VariantAxes = dynamic(() => import("./pdp_variants.axes.client").then((m) => m.VariantAxes));
