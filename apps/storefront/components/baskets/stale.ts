/** Why an order route placed nothing although the order was fine: the basket stopped being what the page shows. */
export function staleWhy(answer: unknown): unknown {
  return typeof answer === "object" && answer !== null && "stale" in answer ? answer.stale : undefined;
}
