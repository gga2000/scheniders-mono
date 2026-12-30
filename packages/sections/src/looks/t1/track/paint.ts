// The net and the cords that hold the pieces, drawn on two canvases: one behind
// the pieces, one before them. White cord has a dark underside and throws a
// shadow on the wall behind it, down and to the right, like everything here.

import type { Net } from "./net";

export interface Cloth {
  cord: string;
  shade: string;
}

/** A cord from a point of a piece to the two knots it is tied to, each where it
 *  is seen. */
export type Tie = readonly [at: Point, one: Point, other: Point];
type Point = readonly [x: number, y: number];

/** How thick a cord is, in cells. */
const THICK = 0.05;
/** How far the wall is behind the goal's mouth, in cells. */
export const WALL = 2.8;
/** Where the shadow of a point falls, for each px it is before the wall. */
export const SUN: Point = [0.42, 0.56];

const lines = (ctx: CanvasRenderingContext2D, net: Net, at: Point[], dx = 0, dy = 0) => {
  ctx.beginPath();
  for (const { a, b } of net.cords) {
    ctx.moveTo(at[a][0] + dx, at[a][1] + dy);
    ctx.lineTo(at[b][0] + dx, at[b][1] + dy);
  }
  ctx.stroke();
};

const knots = (ctx: CanvasRenderingContext2D, net: Net, at: Point[], r: number, dx = 0, dy = 0) => {
  ctx.beginPath();
  net.knots.forEach(({ tied }, i) => {
    if (tied) return;
    ctx.moveTo(at[i][0] + dx + r, at[i][1] + dy);
    ctx.arc(at[i][0] + dx, at[i][1] + dy, r, 0, 7);
  });
  ctx.fill();
};

const start = (ctx: CanvasRenderingContext2D, net: Net, { cord, shade }: Cloth) => {
  ctx.clearRect(0, 0, net.wide, net.high);
  ctx.lineCap = ctx.lineJoin = "round";
  return (colour: "cord" | "shade", alpha: number, width: number) => {
    ctx.strokeStyle = ctx.fillStyle = colour === "cord" ? cord : shade;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
  };
};

/** `at`: where each knot is seen. */
export function paintNet(ctx: CanvasRenderingContext2D, net: Net, at: Point[], cloth: Cloth) {
  const pen = start(ctx, net, cloth);
  const thick = net.cell * THICK;
  const wall = net.cell * WALL;
  pen("shade", 0.27, thick);
  lines(
    ctx,
    net,
    net.knots.map(({ x, y, z }) => {
      const off = Math.max(0, wall - z);
      return [x + SUN[0] * off, y + SUN[1] * off];
    }),
  );
  pen("shade", 0.55, thick * 1.15);
  lines(ctx, net, at, 0.5, 0.9);
  pen("cord", 1, thick);
  lines(ctx, net, at);
  pen("shade", 0.5, thick);
  knots(ctx, net, at, thick, 0.4, 1);
  pen("cord", 1, thick);
  knots(ctx, net, at, thick * 0.92);
}

/** `tube`: how thick the posts and the bar are. A cord that is tied to them
 *  goes around, so it is seen as far as their edge. */
export function paintTies(ctx: CanvasRenderingContext2D, net: Net, ties: Tie[], cloth: Cloth, tube: number) {
  const pen = start(ctx, net, cloth);
  const thick = net.cell * THICK;
  ctx.save();
  ctx.beginPath();
  ctx.rect(tube / 2, tube / 2, net.wide - tube, net.high);
  ctx.clip();
  for (const [colour, alpha, width, off] of [["shade", 0.45, thick * 1.25, 1], ["cord", 1, thick * 1.05, 0]] as const) {
    pen(colour, alpha, width);
    for (const [at, one, other] of ties) {
      ctx.beginPath();
      ctx.moveTo(one[0] + off / 2, one[1] + off);
      ctx.lineTo(at[0] + off / 2, at[1] + off);
      ctx.lineTo(other[0] + off / 2, other[1] + off);
      ctx.stroke();
      ctx.beginPath();
      for (const [[x, y], r] of [[one, 1.15], [other, 1.15], [at, 0.95]] as const) {
        ctx.moveTo(x + off / 2 + width * r, y + off);
        ctx.arc(x + off / 2, y + off, width * r, 0, 7);
      }
      ctx.fill();
    }
  }
  ctx.restore();
}
