// Each edit is a single CodeMirror transaction, including its new selection.
export const snippets = {
  Table:
    "| Column A | Column B |\n| --- | --- |\n| First | Second |\n| Third | Fourth |",
  Divider: "---",
  Tabs: ':::: tabs {label="Options"}\n::: tab {title="First"}\nFirst tab\n:::\n::: tab {title="Second"}\nSecond tab\n:::\n::::',
  "Two columns":
    ':::: grid {columns=2}\n::: card {title="Left"}\nLeft column\n:::\n::: card {title="Right"}\nRight column\n:::\n::::',
  Timeline:
    ':::: timeline {label="Milestones"}\n::: milestone {title="Start"}\nFirst step\n:::\n::: milestone {title="Launch"}\nFinal step\n:::\n::::',
  Progress:
    '::: progress {label="Review" value=3 max=5}\nThree of five complete\n:::',
  Chart:
    '```chart\n{\n  "type": "bar",\n  "title": "Monthly views",\n  "labels": ["Jan", "Feb", "Mar"],\n  "series": [{"name": "Views", "values": [10, 24, 16]}]\n}\n```',
  Flowchart: "```flow\nWrite → Review → Publish\n```",
  Mermaid:
    "```mermaid\nflowchart LR\n  A[Write] --> B[Review] --> C[Publish]\n```",
  Math: "$$\nE = mc^2\n$$",
};
const inline = {
  Bold: "**",
  Italic: "*",
  Strikethrough: "~~",
  Highlight: "==",
  "Inline code": "`",
  Badge: ":badge[",
  Tag: ":tag[",
  "Keyboard key": ":kbd[",
  Spoiler: ":spoiler[",
};
const blocks = {
  Notice: "notice {variant=warning}",
  Card: 'card {title="Card title"}',
  Disclosure: 'disclosure {title="Read more"}',
  "Attributed quote": 'quote {by="Author"}',
  Hero: 'hero {eyebrow="Introduction"}',
  Metric: 'metric {label="Articles" value="12"}',
};
const prefixes = {
  Quote: "> ",
  "Bullet list": "- ",
  Checklist: "- [ ] ",
  "Numbered list": "1 ",
};
export function format(source, from, to, command, options = {}) {
  const selected = source.slice(from, to);
  const replace = (insert, offset = 0, length = insert.length) => ({
    changes: { from, to, insert },
    selection: { anchor: from + offset, head: from + offset + length },
  });
  if (Object.hasOwn(inline, command)) {
    const left = inline[command],
      right = left.endsWith("[") ? "]" : left;
    if (
      source.slice(0, from).endsWith(left) &&
      source.slice(to).startsWith(right) &&
      !(
        command === "Italic" &&
        source.slice(0, from).endsWith("**") &&
        source.slice(to).startsWith("**")
      )
    ) {
      from -= left.length;
      to += right.length;
      return replace(selected);
    }
    const text = selected || "text";
    return replace(left + text + right, left.length, text.length);
  }
  if (command === "Link" || command === "Image") {
    const text = options.text.replace(/([\\[\]])/g, "\\$1");
    const url = options.url
      .replaceAll("(", "%28")
      .replaceAll(")", "%29")
      .replaceAll(" ", "%20");
    const value =
      (command === "Image" ? "!" : "") + "[" + text + "](" + url + ")";
    return replace(value, value.length, 0);
  }
  const heading = /^H[1-6]$/.test(command);
  if (heading || command === "Paragraph" || Object.hasOwn(prefixes, command)) {
    from = source.slice(0, from).lastIndexOf("\n") + 1;
    const end = source.indexOf("\n", selected.endsWith("\n") ? to - 1 : to);
    to = end < 0 ? source.length : end;
    const lines = source.slice(from, to).split("\n");
    const prefix = heading
      ? "#".repeat(Number(command[1])) + " "
      : prefixes[command] || "";
    const clear = lines.every((line) =>
      command === "Numbered list"
        ? /^\d+\. /.test(line)
        : line.startsWith(prefix) &&
          !(command === "Bullet list" && /^- \[[ xX]\] /.test(line)),
    );
    const result = lines
      .map((line, i) => {
        const plain = line.replace(
          /^(?:#{1,6} |> |[-*+] (?:\[[ xX]\] )?|\d+\. )/,
          "",
        );
        return (
          (clear ? "" : command === "Numbered list" ? i + 1 + ". " : prefix) +
          plain
        );
      })
      .join("\n");
    return selected ? replace(result) : replace(result, result.length, 0);
  }
  const before = source.slice(0, from),
    after = source.slice(to);
  const pad = (s) =>
    !s || s.startsWith("\n\n") ? "" : s.startsWith("\n") ? "\n" : "\n\n";
  const start =
    !before || before.endsWith("\n\n")
      ? ""
      : before.endsWith("\n")
        ? "\n"
        : "\n\n";
  let value = snippets[command],
    offset = 0,
    length = 0;
  if (command === "Code block" || Object.hasOwn(blocks, command)) {
    const fence =
      command === "Code block"
        ? "`".repeat(
            (selected.match(/`+/g) || []).reduce(
              (n, x) => Math.max(n, x.length + 1),
              3,
            ),
          )
        : ":::";
    const open =
      fence + (command === "Code block" ? "" : " " + blocks[command]) + "\n";
    const text = selected || (command === "Code block" ? "code" : "Content");
    value = open + text + "\n" + fence;
    offset = open.length;
    length = text.length;
  } else {
    // Standalone templates go after the selection without deleting its contents.
    if (!Object.hasOwn(snippets, command)) throw Error("Unknown Markdown tool");
    value = (selected ? selected + "\n\n" : "") + value + "\n\n";
    return replace(start + value, start.length + value.length, 0);
  }
  return replace(start + value + pad(after), start.length + offset, length);
}
