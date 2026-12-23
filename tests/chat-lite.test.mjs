import { test } from "node:test";
import assert from "node:assert/strict";
import { evaluateMath, wordStats, makePassword, base64, liteReply } from "../chat/lite.js";

test("math evaluator", () => {
  assert.equal(evaluateMath("17*24+13"), 421);
  assert.equal(evaluateMath("(2+3)*4"), 20);
  assert.equal(evaluateMath("hello"), null);
  assert.equal(evaluateMath("1;process.exit()"), null);
});
test("word stats and password", () => {
  assert.equal(wordStats("one two three.").words, 3);
  assert.equal(makePassword(20).length, 20);
  assert.equal(makePassword(4).length, 8);
});
test("base64 round trip", () => {
  assert.equal(base64(base64("gravion"), true), "gravion");
});
test("lite replies: knowledge, tools, honest fallback", async () => {
  assert.match(await liteReply("IDOR vs BOLA"), /BOLA/);
  assert.equal(await liteReply("17*24+13"), "**421**");
  assert.match(await liteReply("sha256 gravion"), /SHA-256/);
  assert.match(await liteReply("random open ended question xyz"), /Gravion Pro/);
});
