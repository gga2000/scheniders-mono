"use client";

// The shared add button of the t2 cards, kept out of every other page's code.
import dynamic from "next/dynamic";

export const AddButton = dynamic(() => import("./add.client").then((m) => m.AddButton));
