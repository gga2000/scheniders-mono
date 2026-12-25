import { describe, expect, it } from "vitest";
import { newestDefinitions } from "./sql-migrations.test-data";

/*
 * SQLSTATE 40001 means "run the transaction again", and the API (PostgREST 14)
 * does: a function that raises it for a stale save is called again and again,
 * refused every time, and the merchant's save never answers. PT409 answers
 * once, with HTTP 409 (20261225083254_stale_saves_answer_409.sql).
 */
describe("functions that refuse a stale save", () => {
  it("answer PT409, never 40001", () => {
    const wrong = [...newestDefinitions()].filter(([, sql]) => /'40001'|serialization_failure/i.test(sql)).map(([fn]) => fn);
    expect(wrong).toEqual([]);
  });
});
