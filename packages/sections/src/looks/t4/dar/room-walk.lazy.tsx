"use client";

import dynamic from "next/dynamic";

export const RoomWalkClient = dynamic(() => import("./room-walk.client").then((m) => m.RoomWalkClient));
