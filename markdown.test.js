import { test } from "node:test";
import assert from "node:assert/strict";
import { format, snippets } from "./markdown.js";
function edit(source, from, to, name, options) {
  const { changes, selection } = format(source, from, to, name, options);
  const text =
    source.slice(0, changes.from) + changes.insert + source.slice(changes.to);
  assert.ok(selection.anchor >= 0 && selection.head <= text.length);
  return [text, selection.anchor, selection.head];
}
test("inline commands keep Thai text selected and can toggle off", () => {
  const source = "a สวัสดี!";
  for (const tool of [
    "Bold",
    "Italic",
    "Inline code",
    "Strikethrough",
    "Highlight",
    "Badge",
  ]) {
    const formatted = edit(source, 2, source.length - 1, tool);
    assert.equal(formatted[0].slice(formatted[1], formatted[2]), "สวัสดี");
    assert.equal(edit(...formatted, tool)[0], source);
  }
});
test("line formatting respects partial and trailing line selections", () => {
  assert.equal(
    edit("one\ntwo\nthree", 1, 8, "Numbered list")[0],
    "1. one\n2. two\nthree",
  );
  assert.equal(edit("\nfirst", 0, 0, "H2")[0], "## \nfirst");
  const list = edit("- foo\n- bar", 0, 11, "Checklist");
  assert.equal(list[0], "- [ ] foo\n- [ ] bar");
  assert.equal(edit(...list, "Paragraph")[0], "foo\nbar");
});
test("templates leave space for more content and preserve selected text", () => {
  for (const name of Object.keys(snippets)) {
    const block = edit("Keep", 0, 4, name);
    assert.equal(block[0], "Keep\n\n" + snippets[name] + "\n\n");
    const next = edit(...block, "Image", { text: "Cover", url: "/a(b).png" });
    assert.ok(next[0].endsWith("\n\n![Cover](/a%28b%29.png)"));
  }
});
test("block tools wrap selected text safely", () => {
  assert.equal(
    edit("abc", 0, 3, "Notice")[0],
    "::: notice {variant=warning}\nabc\n:::",
  );
  assert.equal(edit("```", 0, 3, "Code block")[0], "````\n```\n````");
});
