import { Piece, type Put } from "./piece";

/** The beads of the tail, from the head back: their size beside the head's. */
const BEADS = [0.74, 0.52, 0.32] as const;
/** Slower than this, in pixels a second, a drop is round; at FAST its tail is whole. */
const SLOW = 260;
const FAST = 1500;
/** Bigger than this it is not a drop any more, but a pill or a card. */
const LARGEST = 60;
/** Where it was, for this many frames back. */
const MEMORY = 24;

/** A piece that pulls a tail of liquid behind it when it flies. The beads follow its real way, so the tail bends with it. */
export class Drop extends Piece {
    private readonly way: { x: number; y: number }[] = [];
    private pace = 0;

    override step(seconds: number): void {
        // Not where the springs start from: a move along a path puts the drop there itself.
        const before = this.way[0] ?? { x: this.x.at, y: this.y.at };
        super.step(seconds);
        const moved = Math.hypot(this.x.at - before.x, this.y.at - before.y) / Math.max(seconds, 0.001);
        this.pace += (moved - this.pace) * 0.4;
        this.way.unshift({ x: this.x.at, y: this.y.at });
        if (this.way.length > MEMORY) this.way.pop();
    }

    override write(put: Put): void {
        const size = Math.min(this.w.at, this.h.at);
        const speed = Math.max(0, Math.min(1, (this.pace - SLOW) / (FAST - SLOW)));
        const tail = Math.max(this.w.at, this.h.at) > LARGEST ? 0 : speed;
        if (tail > 0) {
            let behind = 0;
            let bead = 0;
            let gap = size * 0.72;
            for (let i = 1; i < this.way.length && bead < BEADS.length; i++) {
                const [a, b] = [this.way[i - 1], this.way[i]];
                const part = Math.hypot(b.x - a.x, b.y - a.y);
                // Several beads may stand between two frames of a fast drop.
                while (bead < BEADS.length && behind + part >= gap) {
                    const share = part > 0 ? (gap - behind) / part : 0;
                    const r = size * BEADS[bead] * tail;
                    if (r > 0.5) put(a.x + (b.x - a.x) * share, a.y + (b.y - a.y) * share, r, r, r, 1, 0, this.colour);
                    gap += size * BEADS[bead] * 0.95;
                    bead++;
                }
                behind += part;
            }
        }
        super.write(put);
    }
}
