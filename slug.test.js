import test from "node:test";
import assert from "node:assert/strict";
import { titleSlug } from "./slug.js";

test("romanize Thai titles and preserve mixed text", () => {
  assert.equal(titleSlug("Hello World สวัสดี 555"), "hello-world-sawatdi-555");
  assert.equal(titleSlug("สวัสดีชาวโลก"), "sawatdi-chao-lok");
  assert.equal(titleSlug("เที่ยวเชียงใหม่ ๒๕๖๙"), "thiao-chiang-mai-2569");
  assert.equal(titleSlug("MDEไทย2569"), "mde-thai-2569");
});
test("slugs fit the filename and URL rules", () => {
  assert.equal(titleSlug(" 📝 Hello, world!  "), "hello-world");
  assert.equal(titleSlug("⭐"), "");
  assert.equal(titleSlug("a".repeat(99) + " ไทย"), "a".repeat(99));
  assert.match(titleSlug("สวัสดี ".repeat(25)), /^[a-z0-9-]{1,100}$/);
});
