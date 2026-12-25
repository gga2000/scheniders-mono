// The sizes a battery's name states, so that the hours the page works out for
// «20 ألف» never stand on a product of ten.

import { toLatinDigits } from "@scheniders/shared";

const NUMBER = /(\d+(?:\.\d+)?)\s*(ألف|الف|هەزار|k(?![a-z]))?/gi;

/** «باور بانك 20 ألف» and «20,000 mAh» both state 20000. */
export function sizesIn(name: string): number[] {
  const plain = toLatinDigits(name).replace(/(\d)[,٬](?=\d{3}(?!\d))/g, "$1");
  return [...plain.matchAll(NUMBER)].map(([, n, thousands]) => Number(n) * (thousands ? 1000 : 1));
}

/** Whether a product's name states every size of a battery's name. */
export function sameSize(product: string, battery: string): boolean {
  const asked = sizesIn(battery);
  const said = sizesIn(product);
  return asked.length > 0 && asked.every((size) => said.includes(size));
}
