import { describe, expect, it } from "vitest";
import { fillHeard, type HeardLine } from "./heard-list";
import { answerHeard, doubtOf, emptyDraft, listDraftSchema, setPieces, viewList, type ListDraft, type ListFor } from "./list-draft";
import { aGood, SETTINGS } from "./test-rows";

const start = emptyDraft("driver");
const line = (over: Partial<HeardLine>): HeardLine => ({ key: "a", said: "درزنين ويفر", count: 2, unit: "dozen", sure: true, ...over });
const shelf = [{ key: "a", most: 60 }, { key: "b", most: 5 }, { key: "c", most: 0 }];
const fill = (lines: HeardLine[], draft: ListDraft = start) => fillHeard(draft, { shop: "", lines }, shelf);

describe("a list that was said, photographed or pasted", () => {
    it("writes dozens, halves and pieces, with nothing to ask when all of it was clear", () => {
        expect(fill([line({ count: 2 })]).draft).toMatchObject({ qty: { a: 24 }, heard: {} });
        expect(fill([line({ count: 1.5 })]).draft.qty).toEqual({ a: 18 });
        expect(fill([line({ count: 7, unit: "piece" })]).draft).toMatchObject({ qty: { a: 7 }, heard: {} });
        expect(fill([line({ count: 0.2, unit: "piece" })]).draft.qty).toEqual({ a: 1 });
    });

    it("marks each row it had to guess, with the words it heard", () => {
        expect(fill([line({ count: 4, unit: null, said: "4 ويفر" })]).draft).toMatchObject({ qty: { a: 48 }, heard: { a: { said: "4 ويفر", why: "unit", count: 4 } } });
        expect(fill([line({ count: null, unit: null })]).draft).toMatchObject({ qty: { a: 12 }, heard: { a: { why: "count" } } });
        expect(fill([line({ count: 3, unit: "carton" })]).draft).toMatchObject({ qty: { a: 36 }, heard: { a: { why: "carton" } } });
        // Which good it is comes before how many.
        expect(fill([line({ count: null, unit: null, sure: false })]).draft.heard.a.why).toBe("good");
    });

    it("sets what was heard, so saying the list twice does not double it, and leaves the other rows alone", () => {
        const before: ListDraft = { ...start, qty: { a: 12, b: 3 }, off: 5_000 };
        const once = fill([line({ count: 2 })], before);
        expect(once.draft).toMatchObject({ qty: { a: 24, b: 3 }, off: 5_000 });
        expect(fill([line({ count: 2 })], once.draft).draft.qty).toEqual({ a: 24, b: 3 });
        expect(once.filled).toEqual(["a"]);
    });

    it("adds up two lines for the same good, and offers no choice between dozens and pieces for them", () => {
        const { draft } = fill([line({ count: 1, said: "درزن ويفر" }), line({ count: 6, unit: null, said: "6 ويفر" })]);
        expect(draft.qty).toEqual({ a: 60 });
        expect(draft.heard.a).toEqual({ said: "درزن ويفر + 6 ويفر", why: "unit", count: null });
    });

    it("says what is not on the list: goods it does not know, sold out, or fewer on the shelf", () => {
        const { draft, left, filled } = fill([line({ key: null, said: "درزن عود" }), line({ key: "gone", said: "مسك" }), line({ key: "b", said: "درزن دخون", count: 1 }), line({ key: "c", said: "فانيلا" })]);
        expect(draft.qty).toEqual({ b: 5 });
        expect(filled).toEqual(["b"]);
        expect(left).toEqual([
            { said: "درزن عود", why: "unknown", pieces: 0 },
            { said: "مسك", why: "unknown", pieces: 0 },
            { said: "درزن دخون", why: "short", pieces: 5 },
            { said: "فانيلا", why: "gone", pieces: 0 },
        ]);
    });
});

describe("a row the reader was not sure of", () => {
    const on: ListFor = { goods: [aGood("a"), aGood("b")], settings: SETTINGS, level: "small", specials: [], held: {} };
    const heard = fillHeard(start, { shop: "", lines: [line({ count: 1, unit: null })] }, viewList(start, on).rows).draft;

    it("is asked about before saving, once, until it is touched or called right", () => {
        const doubt = doubtOf(viewList(heard, on), 0, [], false);
        expect(doubt).toMatchObject({ about: "heard", rows: [{ key: "a" }] });
        if (!doubt) throw new Error("no doubt");
        expect(doubtOf(viewList(heard, on), 0, [doubt.key], false)).toBeNull();
        expect(doubtOf(viewList(answerHeard(heard, "a"), on), 0, [], false)).toBeNull();
        const touched = setPieces(heard, viewList(heard, on).rows[0], 24);
        expect(touched.heard).toEqual({});
        expect(doubtOf(viewList(touched, on), 0, [], false)).toBeNull();
    });

    it("still asks after the list was left and opened again, and older drafts open without marks", () => {
        expect(listDraftSchema.parse(JSON.parse(JSON.stringify(heard))).heard).toEqual(heard.heard);
        const older = Object.fromEntries(Object.entries(start).filter(([field]) => field !== "heard"));
        expect(listDraftSchema.parse(older).heard).toEqual({});
    });
});
