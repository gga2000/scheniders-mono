"use client";

// pdp_info_tabs's browser code, loaded only on a page that shows it: the store
// routes reach every section through the registry, so a static import here
// would put this code in every page's first download. Tests import the
// .client module itself (vitest alias).
import dynamic from "next/dynamic";

export const PdpInfoTabsRender = dynamic(() => import("./pdp_info_tabs.client").then((m) => m.PdpInfoTabsRender));
