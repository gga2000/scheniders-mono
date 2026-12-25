"use client";
import dynamic from "next/dynamic";
/** Client chunk loaded only on pages that render the measuring wall. */
export const RoomFitClient = dynamic(() => import("./room-fit.client").then((m) => m.RoomFitClient));
