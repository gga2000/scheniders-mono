/** Steps a spring takes in each frame: with one, the quick ones would swing wider every frame. */
const STEPS = 4;

/** A number that goes to its goal like a weight on a spring. */
export class Spring {
    speed = 0;
    goal: number;

    /** `pull`: how quickly it goes. `calm`: how much it swings at the end, 1 not at all, less more. */
    constructor(public at = 0, private pull = 14, private calm = 0.6) {
        this.goal = at;
    }

    go(goal: number, pull = this.pull, calm = this.calm): this {
        this.goal = goal;
        this.pull = pull;
        this.calm = calm;
        return this;
    }

    /** It is simply there, at rest. */
    set(at: number): this {
        this.at = this.goal = at;
        this.speed = 0;
        return this;
    }

    step(seconds: number): void {
        const part = seconds / STEPS;
        for (let i = 0; i < STEPS; i++) {
            this.speed += (-2 * this.calm * this.pull * this.speed - this.pull * this.pull * (this.at - this.goal)) * part;
            this.at += this.speed * part;
        }
    }
}
