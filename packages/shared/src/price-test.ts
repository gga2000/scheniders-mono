import { z } from "zod";
import { hashToBucket } from "./types/store-config-v2-resolver";

// =====================================================================
// Price tests: one product sold at several prices at once.
// =====================================================================
// Each storefront visitor is kept on one arm (price) for the whole test: the
// arm is a hash of the test id and the visitor key, split equally, so the
// product page, every product card, the cart, the checkout and the report
// all agree without a lookup. The winner is the arm that earns the most
// profit per visitor — not the most orders — counting each order's goods
// cost, courier fee, platform fee, cancels and parcels refused at the door.
// =====================================================================

export const priceTestArmSchema = z.object({
  id: z.string().min(1).max(16),
  price: z.number().int().positive(),
});
export type PriceTestArm = z.infer<typeof priceTestArmSchema>;

export const priceTestArmsSchema = z
  .array(priceTestArmSchema)
  .min(2)
  .max(4)
  .refine((arms) => new Set(arms.map((a) => a.id)).size === arms.length, "arm ids must be unique");

export interface RunningPriceTest {
  id: string;
  product_id: string;
  arms: PriceTestArm[];
}

/** The arm this visitor sees, equal split, the same on every request. */
export function priceTestArmFor(test: RunningPriceTest, visitorKey: string): PriceTestArm {
  return test.arms[hashToBucket(`${test.id}:${visitorKey}`, test.arms.length)];
}

// ---------------------------------------------------------------------
// The report
// ---------------------------------------------------------------------

export const priceTestReportSchema = z.object({
  test: z.object({
    id: z.string(),
    name: z.string(),
    product_id: z.string(),
    status: z.enum(["running", "stopped"]),
    started_at: z.string(),
    stopped_at: z.string().nullable(),
    courier_fee_iqd: z.number(),
  }),
  odds: z.object({ ship: z.number().min(0).max(1), deliver: z.number().min(0).max(1) }),
  arms: z.array(z.object({ id: z.string(), price: z.number(), visitors: z.number().int().nonnegative() })),
  orders: z.array(
    z.object({
      arm_id: z.string(),
      outcome: z.enum(["delivered", "refused", "cancelled", "shipped", "open"]),
      profit_if_delivered: z.number(),
      loss_if_refused: z.number(),
      created_at: z.string(),
    }),
  ),
});
export type PriceTestReport = z.infer<typeof priceTestReportSchema>;
type ReportOrder = PriceTestReport["orders"][number];

/** A test calls no winner before this many days (weekday mix) … */
export const PRICE_TEST_MIN_DAYS = 3;
/** … nor before every arm has this many orders. */
export const PRICE_TEST_MIN_ORDERS_PER_ARM = 20;
/** Chance the leader is truly best before it is called the winner. */
export const PRICE_TEST_WIN_CHANCE = 0.95;
/** After this many days with no winner, the prices earn about the same. */
export const PRICE_TEST_TIE_DAYS = 14;

export interface PriceTestArmResult {
  id: string;
  price: number;
  visitors: number;
  orders: number;
  delivered: number;
  refused: number;
  cancelled: number;
  onTheWay: number;
  /** Orders per 100 visitors. */
  ordersPer100: number;
  /** Expected profit (IQD) per 100 visitors, open orders at the shop's odds. */
  profitPer100: number;
  /** 90% range of profit per 100 visitors. */
  low: number;
  high: number;
  /** Chance this arm earns the most per visitor. */
  chanceBest: number;
  /** Expected IQD per 100 visitors given up by picking this arm. */
  expectedLoss: number;
}

export type PriceTestVerdict =
  | { kind: "too_early"; daysLeft: number; ordersNeeded: number }
  | { kind: "no_winner_yet"; leaderId: string }
  | { kind: "winner"; armId: string }
  | { kind: "about_the_same"; leaderId: string };

export interface PriceTestAnalysis {
  days: number;
  arms: PriceTestArmResult[];
  verdict: PriceTestVerdict;
  /** The visitor split is off (p < 0.001): the counting is broken somewhere. */
  splitProblem: boolean;
}

/** Deterministic PRNG so a page refresh shows the same numbers. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rand: () => number): number {
  const u = Math.max(rand(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

/** Gamma(shape, 1) by Marsaglia–Tsang. */
function gamma(shape: number, rand: () => number): number {
  if (shape < 1) return gamma(shape + 1, rand) * Math.pow(Math.max(rand(), 1e-12), 1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = normal(rand);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rand();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

function beta(a: number, b: number, rand: () => number): number {
  const x = gamma(a, rand);
  return x / (x + gamma(b, rand));
}

/** Delivered / refused chances of one order, from its state and the shop's odds. */
function outcomeOdds(o: ReportOrder, odds: PriceTestReport["odds"]): { pD: number; pR: number } {
  switch (o.outcome) {
    case "delivered":
      return { pD: 1, pR: 0 };
    case "refused":
      return { pD: 0, pR: 1 };
    case "cancelled":
      return { pD: 0, pR: 0 };
    case "shipped":
      return { pD: odds.deliver, pR: 1 - odds.deliver };
    case "open":
      return { pD: odds.ship * odds.deliver, pR: odds.ship * (1 - odds.deliver) };
  }
}

function quantile(sorted: Float64Array, q: number): number {
  if (sorted.length === 0) return 0;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * (sorted.length - 1))));
  return sorted[i];
}

/** Chi-square (df = arms - 1) check that visitors split equally. */
function splitIsOff(counts: number[]): boolean {
  const total = counts.reduce((s, n) => s + n, 0);
  if (total < 200) return false;
  const expected = total / counts.length;
  const chi = counts.reduce((s, n) => s + (n - expected) ** 2 / expected, 0);
  // Critical values at p = 0.001 for df 1..3.
  const critical = [10.828, 13.816, 16.266][counts.length - 2] ?? 16.266;
  return chi > critical;
}

/**
 * Profit per visitor for each arm with its uncertainty, the chance each arm
 * is best, and whether a winner can be called. Conversion is Beta(1+k, 1+n-k);
 * profit per order is a Bayesian bootstrap over the arm's orders, with each
 * order still on its way drawn delivered / refused / cancelled at the shop's
 * own odds. Same input, same output (seeded).
 */
export function analyzePriceTest(
  report: PriceTestReport,
  now: Date,
  draws = 20000,
): PriceTestAnalysis {
  const rand = mulberry32(0x5eed);
  const start = new Date(report.test.started_at).getTime();
  const end = report.test.stopped_at ? new Date(report.test.stopped_at).getTime() : now.getTime();
  const days = Math.max(0, (end - start) / 86_400_000);

  const perArm = report.arms.map((arm) => {
    const orders = report.orders.filter((o) => o.arm_id === arm.id);
    const odds = orders.map((o) => outcomeOdds(o, report.odds));
    // An order tags its visitor as seen, so visitors never fall below orders.
    const visitors = Math.max(arm.visitors, orders.length);
    const expected = orders.reduce(
      (s, o, i) => s + odds[i].pD * o.profit_if_delivered - odds[i].pR * o.loss_if_refused,
      0,
    );
    return { arm, orders, odds, visitors, expected };
  });

  const samples = perArm.map(() => new Float64Array(draws));
  for (let d = 0; d < draws; d++) {
    perArm.forEach((a, idx) => {
      const k = a.orders.length;
      const conv = beta(1 + k, 1 + a.visitors - k, rand);
      let mean = 0;
      if (k > 0) {
        let wSum = 0;
        let vSum = 0;
        for (let i = 0; i < k; i++) {
          const w = -Math.log(Math.max(rand(), 1e-12));
          const u = rand();
          const { pD, pR } = a.odds[i];
          const value = u < pD ? a.orders[i].profit_if_delivered : u < pD + pR ? -a.orders[i].loss_if_refused : 0;
          wSum += w;
          vSum += w * value;
        }
        mean = vSum / wSum;
      }
      samples[idx][d] = conv * mean * 100;
    });
  }

  const wins = perArm.map(() => 0);
  const lossSum = perArm.map(() => 0);
  for (let d = 0; d < draws; d++) {
    let best = -Infinity;
    samples.forEach((s) => {
      if (s[d] > best) best = s[d];
    });
    // A tie (no orders yet on either arm: both 0) is shared, so an empty
    // test reads 50/50 instead of crediting the first arm.
    const tied = samples.filter((s) => s[d] === best).length;
    samples.forEach((s, idx) => {
      if (s[d] === best) wins[idx] += 1 / tied;
    });
    samples.forEach((s, idx) => {
      lossSum[idx] += best - s[d];
    });
  }

  const arms: PriceTestArmResult[] = perArm.map((a, idx) => {
    const sorted = Float64Array.from(samples[idx]).sort();
    const count = (o: string) => a.orders.filter((x) => x.outcome === o).length;
    return {
      id: a.arm.id,
      price: a.arm.price,
      visitors: a.visitors,
      orders: a.orders.length,
      delivered: count("delivered"),
      refused: count("refused"),
      cancelled: count("cancelled"),
      onTheWay: count("shipped") + count("open"),
      ordersPer100: a.visitors > 0 ? (a.orders.length / a.visitors) * 100 : 0,
      profitPer100: a.visitors > 0 ? Math.round((a.expected / a.visitors) * 100) : 0,
      low: Math.round(quantile(sorted, 0.05)),
      high: Math.round(quantile(sorted, 0.95)),
      chanceBest: wins[idx] / draws,
      expectedLoss: Math.round(lossSum[idx] / draws),
    };
  });

  const leader = arms.reduce((b, a) => (a.chanceBest > b.chanceBest ? a : b), arms[0]);
  const fewestOrders = Math.min(...arms.map((a) => a.orders));
  let verdict: PriceTestVerdict;
  if (days < PRICE_TEST_MIN_DAYS || fewestOrders < PRICE_TEST_MIN_ORDERS_PER_ARM) {
    verdict = {
      kind: "too_early",
      daysLeft: Math.max(0, Math.ceil(PRICE_TEST_MIN_DAYS - days)),
      ordersNeeded: Math.max(0, PRICE_TEST_MIN_ORDERS_PER_ARM - fewestOrders),
    };
  } else if (leader.chanceBest >= PRICE_TEST_WIN_CHANCE) {
    verdict = { kind: "winner", armId: leader.id };
  } else if (days >= PRICE_TEST_TIE_DAYS && leader.expectedLoss <= Math.abs(leader.profitPer100) * 0.02) {
    verdict = { kind: "about_the_same", leaderId: leader.id };
  } else {
    verdict = { kind: "no_winner_yet", leaderId: leader.id };
  }

  return {
    days,
    arms,
    verdict,
    splitProblem: splitIsOff(report.arms.map((a) => a.visitors)),
  };
}
