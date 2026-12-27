/**
 * What Bimo does next on a page, all by himself: a game where there is room for
 * it, a walk to somewhere else, sleep when nobody is there. He answers what
 * happens to the orders, and keeps calm while the merchant works. The page
 * (components/helper/page) tells him what there is to see and to hear.
 */
import { TICK } from "../liquid";
import type { Doing, PageBimo } from "./bimo";
import { enters, hangs, purrs, wakes } from "./hand";
import { GLADLY } from "./looks";
import { ANSWERS, searches, shrugs, stamps, type AnswerName } from "./orders";
import { PLAYS, sleeps, waves, type Play, type PlayName } from "./plays";
import { comesOut, comesUp, goes, leaves, rolls, skates } from "./ways";
import { closest, gapOver, HALF, headroom, isClear, isIn, isInView, ledgeUnder, rooms, routeTo, somewhere, STANDS, type Hop, type Ledge, type Place, type Room } from "./world";

const { abs, floor, hypot, max, min, sign } = Math;

/** What happened on the page. Only what is true. */
export type News = {
    what: "new" | "confirmed" | "sent" | "paid" | "lost" | "unanswered" | "cleared" | "late";
    /** The edge of the order it is about, when the page shows it. */
    ledge?: string;
    /** How many orders at once. */
    count?: number;
};
const ANSWER = { new: "plants", confirmed: "stamps", sent: "sends", paid: "collects", lost: "mourns", unanswered: "phones", cleared: "finishes", late: "waits" } as const satisfies Record<News["what"], AnswerName>;

/** The merchant works for so long after a press, a key or a scroll: he stays where he is and plays small. */
const WORKS_FOR = 4;
/** After a key he does not start anything new for this long. */
const STILL_FOR = 2.5;
/** Nobody there for so long: he lies down. And after so long asleep he is a picture, until somebody comes. */
const SLEEPS_AFTER = 70;
const BREATHES_FOR = 30;
/** Seconds after a scroll before he shows up where the merchant stopped. */
const FOLLOWS_AFTER = 0.7;
/** Confirmed within so many seconds of the one before: a series, and he gets more and more into it. */
const SERIES = 14;
/** How far he runs for a place with enough room to answer. */
const RUNS_FOR = 240;
/** The news of an order is there before its card is: he waits so many seconds for it. */
const CARD_COMES = 1;
/** How much he likes to be there. */
const LIKES = { card: 4, panel: 2, bar: 1 } as const satisfies Record<Ledge["kind"], number>;
/** What he needs to stand anywhere. */
const STANDING: Room = [HALF + 2, HALF + 2, STANDS + 1, 0];
/** And to lie down, with what he dreams over his head. */
const LYING: Room = [32, 40, 48, 0];

type Way = { route: Hop[]; place: Place };

export class Life {
    clock = 0;
    private left = 0;
    /** The lowest point of his button, while the page shows it. */
    home: { x: number; y: number } | null = null;
    /** He is asked to stay in his button. */
    private staysHome = false;
    /** He has left it. */
    private hasLeft = false;
    /** The next time he comes out of it, and not up from behind an edge. */
    private fromHome = true;

    private workedAt = -Infinity;
    private typedAt = -Infinity;
    private seenAt = 0;
    private nextAt = 0;
    private comesAt = 0;
    private outOfSight = 0;
    private asleepSince: number | null = null;

    private news: (News & { at: number })[] = [];
    private answering: News["what"] | null = null;
    private series = { count: 0, at: -Infinity };
    private search: { open: boolean; found: number | null } | null = null;
    private did = false;
    /** The games he played, the last one at the end. */
    private played: PlayName[] = [];
    private pointer = { x: 0, y: 0, at: -Infinity, way: 0, run: 0, turns: 0 };

    /** `greets`: he says hello when he comes. */
    constructor(
        readonly bimo: PageBimo,
        private greets = false,
    ) {}

    /* ---- What reaches him ---- */

    /** The merchant pressed something, there on the page. He looks what it is. */
    works(at?: { x: number; y: number }): void {
        this.workedAt = this.clock;
        this.somebody();
        if (at && !this.bimo.busy && this.bimo.ledge) this.bimo.lookTo(at.x, at.y, 0.9);
    }
    types(): void {
        this.typedAt = this.clock;
        this.works();
    }
    /** What is in view changes: he waits until it stands. */
    scrolls(): void {
        this.comesAt = max(this.comesAt, this.clock + FOLLOWS_AFTER);
        this.works();
    }
    hears(news: News): void {
        if (this.staysHome) return;
        // Twice the same before he could answer is one answer. The newest matters most.
        this.news = [...this.news.filter(({ what }) => what !== news.what).slice(-2), { ...news, at: this.clock }];
        if (news.what === "confirmed") this.series = { count: (this.clock - this.series.at < SERIES ? this.series.count : 0) + (news.count ?? 1), at: this.clock };
    }
    /** The merchant looks for an order. Closed with what was found, or null when they gave up. */
    looksFor(open: boolean, found: number | null = null): void {
        if (this.staysHome) return;
        if (open !== (this.search?.open ?? false)) this.search = { open, found };
    }

    /** The pointer, on the page. */
    points(x: number, y: number): void {
        const { pointer, bimo } = this;
        const moved = x - pointer.x;
        const over = this.isOn(x, y);
        if (over && this.clock - pointer.at < 0.4) {
            const turned = moved * pointer.way < 0;
            if (turned && pointer.run > 9) pointer.turns++;
            pointer.run = turned ? abs(moved) : pointer.run + abs(moved);
        } else pointer.turns = 0;
        if (moved !== 0) pointer.way = sign(moved);
        Object.assign(pointer, { x, y, at: this.clock });
        this.somebody();
        // Three times to and fro over him: someone strokes him.
        if (pointer.turns >= 3 && bimo.ledge && !bimo.hand && this.asleepSince === null) {
            pointer.turns = 0;
            this.begin(() => purrs(bimo));
        }
    }
    isOn(x: number, y: number): boolean {
        const { rig, out } = this.bimo;
        const middle = rig.middle;
        return out && abs(x - middle.x) < rig.half + 5 && abs(y - middle.y) < rig.height / 2 + 9;
    }

    grab(x: number, y: number): void {
        const { bimo } = this;
        this.somebody();
        bimo.hand = { x, y };
        this.asleepSince = null;
        this.answering = null;
        this.did = true;
        bimo.seize(() => hangs(bimo));
    }
    drag(x: number, y: number): void {
        if (this.bimo.hand) this.bimo.hand = { x, y };
        this.somebody();
    }
    /** True when that was over his button, and he is home. */
    letGo(): boolean {
        const { bimo, home } = this;
        const { hand } = bimo;
        bimo.hand = null;
        if (!hand || !home || hypot(hand.x - home.x, hand.y - home.y + 20) > 44) return false;
        this.staysHome = true;
        this.hasLeft = false;
        this.news = [];
        this.search = null;
        bimo.seize(() => enters(bimo, home));
        return true;
    }

    /** Up and away: into his panel, or home. */
    goes(): void {
        const { bimo } = this;
        this.staysHome = true;
        this.hasLeft = false;
        this.asleepSince = null;
        this.news = [];
        this.search = null;
        if (bimo.out) bimo.seize(() => leaves(bimo));
        else bimo.quit();
    }
    /** Out of his button, in so many seconds. */
    comes(after: number): void {
        this.staysHome = false;
        this.fromHome = true;
        this.comesAt = this.clock + after;
    }
    /** Whether his button is empty. */
    get isOut(): boolean {
        return this.bimo.out || this.hasLeft;
    }
    get isAsleep(): boolean {
        return this.asleepSince !== null;
    }

    /* ---- Time ---- */

    /** Goes on by so much time, in whole ticks. The rest waits for the next frame. False: nothing changed yet. */
    step(seconds: number): boolean {
        this.left += seconds;
        const ticks = floor(this.left / TICK + 1e-6);
        this.left -= ticks * TICK;
        for (let i = 0; i < ticks; i++) {
            this.clock += TICK;
            this.stayInSight();
            if (!this.bimo.hand) this.decide();
            this.bimo.step(TICK);
        }
        return ticks > 0;
    }

    /** Seconds until something of him moves. 0: right now. */
    get rests(): number {
        const { bimo, clock } = this;
        if (this.asleepSince !== null && clock - this.asleepSince > BREATHES_FOR) return Infinity;
        if (bimo.moves || this.news.length > 0 || this.search !== null || clock - this.pointer.at < 0.3) return 0;
        if (!bimo.out) return this.staysHome ? Infinity : max(0.05, this.comesAt - clock);
        return min(bimo.face.rests, max(0, this.nextAt - clock));
    }

    /** Someone is there. */
    private somebody(): void {
        this.seenAt = this.clock;
        if (this.asleepSince === null) return;
        this.asleepSince = null;
        this.begin(() => wakes(this.bimo));
    }

    private begin(doing: () => Doing, answering: News["what"] | null = null): void {
        this.did = true;
        this.answering = answering;
        this.bimo.start(doing);
    }

    /** Scrolled away with what he stands on, he is gone, and comes back where the merchant is. */
    private stayInSight(): void {
        const { bimo } = this;
        const { view } = bimo.world;
        const gone = bimo.out && bimo.ledge !== null && !bimo.onTheWay && !bimo.hand && (bimo.rig.y < view.top + 6 || bimo.rig.y - STANDS > view.bottom);
        this.outOfSight = gone ? this.outOfSight + TICK : 0;
        if (this.outOfSight < 0.15) return;
        this.asleepSince = null;
        this.fromHome = false;
        bimo.quit();
        this.comesAt = max(this.comesAt, this.clock + 0.25);
    }

    private decide(): void {
        const { bimo, clock } = this;
        if (this.staysHome) return;
        if (!bimo.busy && this.did) {
            // Done. A little nothing, longer while the merchant works.
            this.did = false;
            this.answering = null;
            this.nextAt = clock + (this.isWorking ? 2.4 + 4 * bimo.luck() : 1.2 + 2.6 * bimo.luck());
        }
        if (!bimo.out) {
            if (!bimo.busy && clock >= this.comesAt) this.come();
            return;
        }
        if (this.answer() || this.look() || bimo.busy) return;
        if (clock - this.pointer.at < 1.2 && hypot(this.pointer.x - bimo.rig.x, this.pointer.y - bimo.rig.y) < 320) bimo.lookTo(this.pointer.x, this.pointer.y, 0.4);
        if (this.search?.open || clock - this.typedAt < STILL_FOR) return;

        const { ledge } = bimo;
        if (!ledge) return;
        if (clock - this.seenAt > SLEEPS_AFTER) {
            this.begin(() => this.lieDown());
            return;
        }
        // Nowhere to stay: off to a better place, at once.
        const stuck = !isIn(rooms(bimo.world, ledge, STANDING), bimo.rig.x);
        if (clock < this.nextAt && !stuck) return;
        const calm = this.isWorking;
        const wants = [() => this.trip(calm), () => this.game(calm)];
        if (!stuck && bimo.luck() > (calm ? 0.3 : 0.4)) wants.reverse();
        for (const want of wants) {
            const doing = want();
            if (!doing) continue;
            this.begin(doing);
            return;
        }
        // No way out of here on foot.
        if (stuck) this.begin(() => leaves(bimo));
        else this.nextAt = clock + 2;
    }

    private get isWorking(): boolean {
        return this.clock - this.workedAt < WORKS_FOR;
    }

    /* ---- What he does about what he heard ---- */

    /** True when he has started to answer. */
    private answer(): boolean {
        const { bimo } = this;
        const heard = this.news[0];
        if (!heard || !bimo.ledge || bimo.onTheWay) return false;
        // One answer after the other, but a second stamp comes right on the first.
        if (this.answering && bimo.busy && !(heard.what === "confirmed" && this.answering === "confirmed")) return false;
        const { play, needs } = ANSWERS[ANSWER[heard.what]];
        const about = heard.what === "new" || heard.what === "late" ? bimo.world.ledges.find(({ id }) => id === heard.ledge) : undefined;
        const there = about ? this.wayTo(about, needs) : null;
        if (heard.what === "new" && heard.ledge && !there && this.clock - heard.at < CARD_COMES) return false;
        this.news.shift();
        this.asleepSince = null;
        const way = there ?? (heard.what === "late" ? null : this.nearby(needs));
        if (!way) return false;
        const count = this.series.count;
        this.begin(() => this.at(way, needs, heard.what === "confirmed" ? (b) => stamps(b, count) : play, true), heard.what);
        return true;
    }

    /** The glass comes out while the merchant looks for something, and goes when they are done. */
    private look(): boolean {
        const { bimo, search } = this;
        if (!search || !bimo.ledge || bimo.onTheWay || (this.answering && bimo.busy)) return false;
        if (search.open) {
            this.search = { ...search, open: true };
            if (this.searching) return true;
            const way = this.nearby(ANSWERS.searches.needs);
            if (!way) return false;
            this.searching = true;
            this.begin(() => this.at(way, ANSWERS.searches.needs, searches, true));
            return true;
        }
        this.search = null;
        this.searching = false;
        const { found } = search;
        if (found === 0) bimo.say("nothing");
        this.begin(() => (found === 0 ? shrugs(bimo) : found === null ? bimo.wait(0.2) : this.found()));
        return true;
    }
    private searching = false;
    private *found(): Doing {
        const { face, rig } = this.bimo;
        face.wear(GLADLY);
        rig.tall.speed += 160;
        yield* this.bimo.wait(0.9);
    }

    /* ---- What he finds to do ---- */

    /** Out of his button, down to what is under it, when the page shows both; else up from behind an edge in the middle of the page. */
    private come(): void {
        const { bimo, home, clock } = this;
        const { world } = bimo;
        const hello = this.greets;
        this.greets = false;
        this.hasLeft = true;
        const under = home && this.fromHome ? ledgeUnder(world, home.x, home.y + 40) : null;
        this.fromHome = false;
        this.did = true;
        if (home && under && isInView(world, under, 0) && isClear(world, { left: home.x - 24, right: home.x + 24, top: home.y + 1, bottom: under.top })) {
            const down = { ledge: under, x: home.x };
            bimo.seize(() => this.then(comesOut(bimo, home, down), hello));
            return;
        }
        const middle = world.view.top + (world.view.bottom - world.view.top) * 0.45;
        const places = world.ledges
            .flatMap((ledge) => {
                const x = somewhere(rooms(world, ledge, STANDING), bimo.luck());
                return x === null ? [] : [{ ledge, x }];
            })
            .sort((a, b) => abs(a.ledge.top - middle) - abs(b.ledge.top - middle));
        const place = places[floor(bimo.luck() * min(3, places.length))];
        if (!place) {
            this.comesAt = clock + 1;
            this.hasLeft = false;
            return;
        }
        const gap = bimo.luck() < 0.35 ? gapOver(world, place.ledge, place.x) : null;
        bimo.seize(() => this.then(comesUp(bimo, place, gap), hello));
    }
    private *then(first: Doing, hello: boolean): Doing {
        yield* first;
        if (!hello) return;
        const { needs } = PLAYS.waves;
        const way = this.nearby(needs) ?? this.elsewhere(needs);
        if (!way) return;
        yield* this.at(way, needs, (b) => {
            b.say("hello");
            return waves(b);
        });
    }

    /** To a place, and what he wants to do there, if there is still room for it. */
    private *at({ route, place }: Way, needs: Room, play: (b: PageBimo) => Doing, hurry = false): Doing {
        const { bimo } = this;
        yield* goes(bimo, route, place.x, hurry);
        const { ledge, world, rig } = bimo;
        if (!ledge || ledge.id !== place.ledge.id || !isIn(rooms(world, ledge, needs), rig.x)) return;
        yield* play(bimo);
    }

    /** The closest spot on his own edge with this much room. */
    private nearby(needs: Room, most = RUNS_FOR): Way | null {
        const { ledge, rig, world } = this.bimo;
        const x = ledge && closest(rooms(world, ledge, needs), rig.x);
        return ledge && x !== null && abs(x - rig.x) <= most ? { route: [], place: { ledge, x } } : null;
    }
    /** To another edge, and a spot on it with this much room. */
    private wayTo(ledge: Ledge, needs: Room, steps = 4): Way | null {
        const { bimo } = this;
        if (!bimo.ledge) return null;
        const free = rooms(bimo.world, ledge, needs);
        if (free.length === 0) return null;
        if (ledge.id === bimo.ledge.id) return this.nearby(needs, Infinity);
        const route = routeTo(bimo.world, { ledge: bimo.ledge, x: bimo.rig.x }, ledge);
        const lands = route?.at(-1)?.to.x;
        if (!route || lands === undefined || route.length > steps) return null;
        return { route, place: { ledge, x: closest(free, lands) ?? lands } };
    }
    /** The other edges in view, in an order of their own each time. Mostly the orders come first: that is where the merchant looks. */
    private get others(): Ledge[] {
        const { ledge, world } = this.bimo;
        return world.ledges
            .filter((other) => other.id !== ledge?.id && isInView(world, other))
            .map((other) => ({ other, turn: this.bimo.luck() ** (1 / LIKES[other.kind]) }))
            .sort((one, two) => two.turn - one.turn)
            .map(({ other }) => other);
    }

    /** A game he has not played for a while, here or where there is room for it. */
    private game(calm: boolean): (() => Doing) | null {
        const names = (Object.keys(PLAYS) as PlayName[]).filter((name) => !calm || isQuiet(name));
        const lately = this.played.filter((name) => names.includes(name)).slice(-floor(names.length * 0.6));
        const fresh = shuffled(names.filter((name) => !lately.includes(name)), () => this.bimo.luck());
        for (const name of [...fresh, ...lately]) {
            const { play, needs } = PLAYS[name];
            const way = this.nearby(needs, calm ? 60 : 420) ?? (calm ? null : this.elsewhere(needs));
            if (!way) continue;
            this.played = [...this.played.filter((other) => other !== name), name];
            return () => this.at(way, needs, play);
        }
        return null;
    }
    private elsewhere(needs: Room): Way | null {
        for (const other of this.others) {
            const way = this.wayTo(other, needs, 3);
            if (way) return way;
        }
        return null;
    }

    /** Somewhere else: along his edge, on foot, rolling or on wheels, or over to another one. */
    private trip(calm: boolean): (() => Doing) | null {
        const { bimo } = this;
        const { ledge, rig, world } = bimo;
        if (!ledge) return null;
        const free = rooms(world, ledge, STANDING);
        const stuck = !isIn(free, rig.x);
        if (stuck || calm || bimo.luck() < 0.4) {
            const to = stuck ? closest(free, rig.x) : somewhere(free, bimo.luck());
            if (to !== null && abs(to - rig.x) > (stuck ? 0 : 70)) {
                const x = calm && !stuck ? rig.x + sign(to - rig.x) * min(160, abs(to - rig.x)) : to;
                if (!isIn(free, x)) return null;
                const far = abs(x - rig.x);
                const over = headroom(world, ledge, min(x, rig.x) - 30, max(x, rig.x) + 30);
                if (!calm && far > 190 && over >= 51 && bimo.luck() < 0.5) return () => skates(bimo, x);
                if (!calm && far > 100 && far < 330 && over >= 40 && bimo.luck() < 0.35) return () => rolls(bimo, x);
                return () => bimo.walk(x);
            }
        }
        const way = this.elsewhere(STANDING);
        return way && (() => goes(bimo, way.route, way.place.x));
    }

    /** To where he is in nobody's way, and to sleep. */
    private *lieDown(): Doing {
        const { bimo } = this;
        const way = this.nearby(LYING, Infinity) ?? this.nearby(STANDING, Infinity);
        if (way) yield* goes(bimo, way.route, way.place.x);
        yield* bimo.settle();
        this.asleepSince = this.clock + 6;
        yield* sleeps(bimo);
    }
}

const isQuiet = (name: PlayName) => (PLAYS[name] as Play).quiet === true;

function shuffled<T>(from: readonly T[], luck: () => number): T[] {
    const list = [...from];
    for (let i = list.length - 1; i > 0; i--) {
        const j = floor(luck() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}
