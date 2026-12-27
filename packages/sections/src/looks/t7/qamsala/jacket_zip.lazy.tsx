"use client";

import dynamic from "next/dynamic";

export const JacketZipClient = dynamic(() => import("./jacket_zip.client").then((m) => m.JacketZipClient));
