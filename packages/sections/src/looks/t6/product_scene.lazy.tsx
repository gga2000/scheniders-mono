"use client";

import dynamic from "next/dynamic";

export const SceneGallery = dynamic(() => import("./product_scene.client").then((m) => m.SceneGallery));
