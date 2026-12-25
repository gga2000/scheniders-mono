// Water out of a can's rose: a few dozen bright threads that fall, and the
// drops that jump where they land.

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  /** Where it lands; a splash has none and fades instead. */
  floor: number;
  life: number;
}

/** All in pixels. */
export interface Ground {
  /** The can's length: everything is sized by it. */
  unit: number;
  /** The pot's middle, its half width and its soil. */
  pot: number;
  half: number;
  soil: number;
  ledge: number;
}

export interface Rose {
  x: number;
  y: number;
  /** Which way it faces. */
  dx: number;
  dy: number;
}

export function fallingWater({ unit, pot, half, soil, ledge }: Ground) {
  let drops: Drop[] = [];
  let owed = 0;
  const gravity = unit * 12;
  const any = (spread: number) => (Math.random() * 2 - 1) * spread;

  return {
    /** Moves everything on by `dt` seconds; with a rose, more comes out. */
    step(dt: number, rose: Rose | null) {
      if (rose) {
        owed += dt * 300;
        for (; owed >= 1; owed--) {
          // Across the rose's face, so the threads fall side by side.
          const across = any(0.092) * unit;
          const speed = unit * (0.62 + Math.random() * 0.22);
          const x = rose.x - rose.dy * across;
          drops.push({
            x,
            y: rose.y + rose.dx * across,
            // The outer threads lean outwards, as from a real rose.
            vx: rose.dx * speed - rose.dy * across * 1.1 + any(unit * 0.03),
            vy: rose.dy * speed + rose.dx * across * 1.1 + any(unit * 0.03),
            size: unit * (0.0035 + Math.random() ** 2 * 0.0085),
            floor: soil + any(unit * 0.03),
            life: 1,
          });
        }
      }
      const splashes: Drop[] = [];
      drops = drops.filter((d) => {
        d.vy += gravity * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.floor === Infinity) return (d.life -= dt * 4.2) > 0;
        if (d.floor < ledge - unit * 0.1 && d.y > d.floor && Math.abs(d.x - pot) > half) d.floor = ledge;
        if (d.y < d.floor) return true;
        if (Math.random() < 0.55) {
          splashes.push({ x: d.x, y: d.floor, vx: any(unit * 0.55), vy: -unit * (0.5 + Math.random() * 0.8), size: d.size * 0.8, floor: Infinity, life: 1 });
        }
        return false;
      });
      drops.push(...splashes);
    },
    draw(pen: CanvasRenderingContext2D) {
      pen.lineCap = "round";
      for (const d of drops) {
        const thread = d.floor === Infinity ? 0.012 : 0.036;
        // The thin ones let the wall through.
        pen.globalAlpha = d.floor === Infinity ? Math.max(0, d.life) * 0.9 : 0.5 + (d.size / unit) * 38;
        pen.lineWidth = d.size;
        pen.beginPath();
        pen.moveTo(d.x, d.y);
        pen.lineTo(d.x - d.vx * thread, d.y - d.vy * thread);
        pen.stroke();
      }
      pen.globalAlpha = 1;
    },
    get dry() {
      return drops.length === 0;
    },
  };
}
