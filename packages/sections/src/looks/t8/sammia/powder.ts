// The powder on the cone: every hit throws some of it out at the shopper.

import { since } from "../motion";

const MOST = 1300;

export interface Powder {
  draw: (canvas: HTMLCanvasElement, beat: number, loud: number) => void;
}

export function makePowder(): Powder {
  // x, y, their speeds, the life left, and the size, one after the other.
  const grains = new Float32Array(MOST * 6);
  let next = 0;
  let alive = 0;
  let before = 0;
  let last = 0;

  return {
    draw: (canvas, beat, loud) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const now = performance.now();
      const dt = since(last, now, 0.05);
      last = now;
      const dense = Math.min(2, window.devicePixelRatio || 1);
      const side = Math.round(canvas.clientWidth * dense);
      if (canvas.width !== side) {
        canvas.width = side;
        canvas.height = side;
      }
      // A new hit: the beat jumped up.
      if (loud > 0.25 && beat > before + 0.25) {
        const many = Math.round(beat * loud * loud * 380);
        for (let i = 0; i < many; i++) {
          const turn = Math.random() * Math.PI * 2;
          const from = 0.07 + Math.random() * 0.16;
          const speed = (0.18 + Math.random() ** 2 * 0.95) * loud * (0.6 + beat * 0.5);
          grains.set([0.5 + Math.cos(turn) * from, 0.5 + Math.sin(turn) * from, Math.cos(turn) * speed, Math.sin(turn) * speed, 1, 0.35 + Math.random() ** 7 * 2.3], next * 6);
          next = (next + 1) % MOST;
        }
        alive = 1;
      }
      before = beat;
      if (!alive) return;
      ctx.clearRect(0, 0, side, side);
      alive = 0;
      for (let i = 0; i < MOST; i++) {
        const g = i * 6;
        if (grains[g + 4] <= 0) continue;
        alive++;
        grains[g + 4] -= dt * 1.5;
        grains[g + 2] *= 1 - dt * 1.6;
        grains[g + 3] = grains[g + 3] * (1 - dt * 1.6) + dt * 0.34;
        grains[g] += grains[g + 2] * dt;
        grains[g + 1] += grains[g + 3] * dt;
        const life = Math.max(0, grains[g + 4]);
        ctx.globalAlpha = Math.min(1, life * 1.7);
        ctx.fillStyle = i % 9 === 0 ? "#ffd9cb" : i % 2 === 0 ? "#ff5236" : "#ff8a6b";
        const size = grains[g + 5] * dense * (1.35 - life * 0.45);
        if (size < 1.6) {
          ctx.fillRect(grains[g] * side - size, grains[g + 1] * side - size, size * 2, size * 2);
          continue;
        }
        ctx.beginPath();
        ctx.arc(grains[g] * side, grains[g + 1] * side, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}
