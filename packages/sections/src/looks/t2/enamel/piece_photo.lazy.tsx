"use client";

// A shop's own photo at the piece's real size, loaded only where one is drawn.
import dynamic from "next/dynamic";

export const PiecePhoto = dynamic(() => import("./piece_photo.client").then((m) => m.PiecePhoto));
