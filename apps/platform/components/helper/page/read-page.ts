import { CORNER, type Box, type Ledge, type World } from "@/lib/helper/bimo/page/world";

/** The boxes of the Orders page he may stand on besides its cards. Any other box joins them with `data-bimo-ledge`. */
const BARS = ".orders-toolbar-group, .orders-toolbar-pill, .orders-collapsed-toolbar, [data-bimo-ledge]";
const PANELS = ".orders-search-panel";
const ROW = "[data-order-row]";
const CARD = ".orders-card-surface";
/** The lines between the columns of a card, and how long one has to be to slide down it. */
const LINES = ".w-px";
const POLE = 60;
/** What keeps its place in the window while the page scrolls. It hides him when it lies higher than he does (`z-20` in bimo-on-page.tsx). */
const STUCK = ".sticky, .fixed";
const HIS_HEIGHT = 20;
/** One thing each, whatever is inside. */
const WHOLE = "button, a, input, textarea, select, img, svg, canvas, video, [role=button], [role=checkbox], [role=switch]";
/** What is his on the page: he does not stand in his own way. */
const HIS = "[data-bimo]";
/** Smaller than this is a line or something hidden, not a thing to keep free. */
const SPECK = 3;
/** A painted box up to this size, like a badge or the tray under the buttons, is a thing too. A bigger one is ground. */
const BADGE = { width: 330, height: 120 };
/** Too narrow to walk on. */
const NARROW = 70;
/** What lies further out of view than this he does not need to know. */
const AROUND = 400;

type Offset = { x: number; y: number };
/** What one part of the page holds, counted from its own corner, so that it stays true when the part moves. */
type Part = { width: number; height: number; things: Box[] };

const boxOf = ({ left, top, right, bottom }: DOMRect, { x, y }: Offset): Box => ({ left: left - x, top: top - y, right: right - x, bottom: bottom - y });

/** Whether it shows by itself, whatever is in it. */
function isPainted(element: Element): boolean {
    const { backgroundColor, backgroundImage, borderTopWidth, borderTopColor } = getComputedStyle(element);
    const shows = (colour: string) => colour !== "transparent" && !/[,/]\s*0(\.0+)?\)$/.test(colour);
    return backgroundImage !== "none" || shows(backgroundColor) || (borderTopWidth !== "0px" && shows(borderTopColor));
}

/** Every word, picture, button and badge in here. `not`: parts that are read by themselves. `isOver`: it lies over the page, so nothing in it is ground, nor is the part itself. */
function thingsIn(part: Element, corner: Offset, { not, isOver = false }: { not?: string; isOver?: boolean } = {}): Box[] {
    const things: Box[] = [];
    const add = (rect: DOMRect) => {
        if (rect.width >= SPECK && rect.height >= SPECK) things.push(boxOf(rect, corner));
    };
    if (isOver && isPainted(part)) {
        add(part.getBoundingClientRect());
        return things;
    }
    const words = document.createRange();
    const walker = document.createTreeWalker(part, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => {
        if (node instanceof Text) return node.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
        const element = node as Element;
        if (element.matches(HIS) || (not && element.matches(not))) return NodeFilter.FILTER_REJECT;
        const rect = element.getBoundingClientRect();
        const isGround = () => rect.width > BADGE.width || rect.height > BADGE.height || element.matches(BARS);
        const isBox = () => rect.width >= SPECK && rect.height >= SPECK && (isOver || !isGround()) && isPainted(element);
        if (!element.matches(WHOLE) && !isBox()) return NodeFilter.FILTER_SKIP;
        add(rect);
        return NodeFilter.FILTER_REJECT;
    });
    while (walker.nextNode()) {
        words.selectNodeContents(walker.currentNode);
        for (const rect of words.getClientRects()) add(rect);
    }
    return things;
}

/**
 * Reads the Orders page as Bimo sees it (lib/helper/bimo/page/world.ts): what he
 * can stand on and what he must not cover. Counted from the corner of `root`. A
 * part that did not change is not read again.
 */
export class PageReader {
    /** Something on the page is not where it was at the last `read`. */
    changed = true;
    private readonly parts = new WeakMap<Element, Part>();
    private readonly names = new WeakMap<Element, string>();
    private named = 0;
    private readonly watch: MutationObserver;
    private readonly sizes: ResizeObserver;

    /** `onChange`: at every first change after a read. */
    constructor(
        private readonly root: HTMLElement,
        private readonly onChange: () => void,
    ) {
        this.watch = new MutationObserver((changes) => {
            // He moves all the time, and nothing else does because of it.
            const others = changes.filter(({ target }) => !(target instanceof Element && target.matches(HIS)));
            for (const { target } of others) this.forget(target);
            if (others.length > 0) this.stir();
        });
        this.watch.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "style", "hidden", "data-rows-shifting"] });
        this.sizes = new ResizeObserver(this.stir);
        this.sizes.observe(root);
        window.addEventListener("scroll", this.stir, { passive: true });
        window.addEventListener("resize", this.stir);
    }
    end(): void {
        this.watch.disconnect();
        this.sizes.disconnect();
        window.removeEventListener("scroll", this.stir);
        window.removeEventListener("resize", this.stir);
    }

    private readonly stir = () => {
        if (this.changed) return;
        this.changed = true;
        this.onChange();
    };
    /** The part this is in has to be read again. */
    private forget(target: Node): void {
        const element = target instanceof Element ? target : target.parentElement;
        this.parts.delete(element?.closest(ROW) ?? this.root);
    }

    /** Where the page's corner is in the window. */
    get corner(): Offset {
        const { left, top } = this.root.getBoundingClientRect();
        return { x: left, y: top };
    }

    read(): World {
        const { root } = this;
        const corner = this.corner;
        const header = document.querySelector(".app-header");
        // At the top of the page the top bar is clear, and he shows between its buttons. Later it is glass, and hides him.
        const isGlass = header !== null && isPainted(header);
        const ceiling = isGlass ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
        const view: Box = { left: 0, top: ceiling - corner.y, right: root.clientWidth, bottom: window.innerHeight - corner.y };
        const near = (box: Box) => box.bottom > view.top - AROUND && box.top < view.bottom + AROUND;

        const ledges: Ledge[] = [];
        const things: Box[] = [];
        const take = (part: Element, not?: string) => {
            const rect = part.getBoundingClientRect();
            if (!near(boxOf(rect, corner))) return;
            let known = this.parts.get(part);
            if (!known || Math.abs(known.width - rect.width) > 0.5 || Math.abs(known.height - rect.height) > 0.5) {
                known = { width: rect.width, height: rect.height, things: thingsIn(part, { x: rect.left, y: rect.top }, { not }) };
                this.parts.set(part, known);
            }
            const [x, y] = [rect.left - corner.x, rect.top - corner.y];
            for (const { left, top, right, bottom } of known.things) things.push({ left: left + x, top: top + y, right: right + x, bottom: bottom + y });
        };
        const stands = (element: Element, id: string, kind: Ledge["kind"], poles?: number[]) => {
            const box = boxOf(element.getBoundingClientRect(), corner);
            // A row of boxes that scrolls sideways hides what is past its ends.
            const strip = kind === "bar" ? element.closest(".overflow-x-auto")?.getBoundingClientRect() : undefined;
            const [from, to] = strip ? [Math.max(box.left, strip.left - corner.x), Math.min(box.right, strip.right - corner.x)] : [box.left, box.right];
            // A pill is round at its ends, more than a corner is.
            const round = kind === "bar" ? Math.max(0, Math.min(parseFloat(getComputedStyle(element).borderTopLeftRadius), (box.bottom - box.top) / 2) - CORNER) : 0;
            const [left, right] = [from + round, to - round];
            if (right - left >= NARROW && box.bottom > box.top && near(box)) ledges.push({ ...box, left, right, id, kind, poles });
        };

        take(root, `${ROW}, ${STUCK}`);
        if (header && !isGlass) things.push(...thingsIn(header, corner, { isOver: true }));
        // These move against the page when it scrolls, so they are read every time.
        for (const part of document.querySelectorAll(STUCK)) {
            if (Number(getComputedStyle(part).zIndex) > HIS_HEIGHT) things.push(...thingsIn(part, corner, { isOver: true }));
        }
        for (const bar of root.querySelectorAll(BARS)) stands(bar, this.nameOf(bar), "bar");
        for (const panel of root.querySelectorAll(PANELS)) stands(panel, this.nameOf(panel), "panel");
        for (const row of root.querySelectorAll<HTMLElement>(ROW)) {
            const orders = (row.dataset.orderGrid ?? row.dataset.orderRow ?? "").split(" ");
            for (const [i, card] of row.querySelectorAll(CARD).entries()) {
                const poles = [...card.querySelectorAll(LINES)].map((line) => line.getBoundingClientRect()).filter(({ height }) => height >= POLE);
                stands(card, orders[i] ?? this.nameOf(card), "card", poles.map(({ left, right }) => (left + right) / 2 - corner.x));
            }
            take(row);
        }
        this.changed = false;
        return { ledges, things, view };
    }

    private nameOf(element: Element): string {
        const name = this.names.get(element) ?? `box-${(this.named += 1)}`;
        this.names.set(element, name);
        return name;
    }
}
