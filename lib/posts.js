import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  readdirSync,
  existsSync,
  lstatSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import YAML from "yaml";
export function check(pass, message = "Invalid input", status = 400) {
  if (!pass) throw Object.assign(Error(message), { status });
}
export function field(value, max, optional = false) {
  check(
    typeof value === "string" &&
      value.length <= max &&
      (optional || value.trim()),
    "Check required fields and length limits",
  );
  return value.trim();
}
export function files(root) {
  const posts = join(root, "posts"),
    history = join(root, "history"),
    media = join(root, "media");
  for (const dir of [posts, history, media])
    mkdirSync(dir, { recursive: true });
  function path(slug) {
    check(
      typeof slug === "string" && /^[a-z0-9][a-z0-9-]{0,99}$/.test(slug),
      "Use lowercase letters, numbers and hyphens for the slug",
    );
    return join(posts, slug + ".md");
  }
  function normalize({
    title,
    topic,
    author,
    date,
    excerpt,
    cover = "",
    status,
    body,
    writerId = "",
  }) {
    check(["draft", "published"].includes(status), "Invalid status");
    check(
      typeof date === "string" &&
        /^\d{4}-\d\d-\d\d$/.test(date) &&
        Number.isFinite(Date.parse(date)) &&
        new Date(date).toISOString().startsWith(date),
      "Invalid date",
    );
    check(
      typeof cover === "string" &&
        (!cover ||
          /^\/(art|media)\/[a-zA-Z0-9_-]+\.(svg|webp|jpg|png)$/.test(cover) ||
          /^https:\/\/[^\s]+$/.test(cover)),
      "Use an uploaded image or HTTPS URL",
    );
    check(
      writerId === "" ||
        writerId === "owner" ||
        /^[a-f0-9]{48}$/.test(writerId),
      "Invalid writer",
    );
    return {
      ...(writerId && { writerId }),
      title: field(title, 180),
      topic: field(topic, 50),
      author: field(author, 90),
      date,
      excerpt: field(excerpt, 500, true),
      cover,
      status,
      body: field(body, 500000),
    };
  }
  function read(slug) {
    const file = path(slug);
    check(existsSync(file) && lstatSync(file).isFile(), "Post not found", 404);
    return parse(slug, readFileSync(file, "utf8"));
  }
  function parse(slug, raw) {
    const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(raw);
    check(match, "Invalid front matter");
    return {
      slug,
      ...normalize({
        ...YAML.parse(match[1], { maxAliasCount: 0 }),
        body: match[2],
      }),
      version: createHash("sha256").update(raw).digest("hex"),
    };
  }
  function list(admin) {
    const result = [];
    for (const f of readdirSync(posts).filter((f) => f.endsWith(".md"))) {
      try {
        const p = read(f.slice(0, -3));
        if (admin || p.status === "published") result.push(p);
      } catch (e) {
        console.warn("Skipped", f, e.message);
      }
    }
    return result.sort((a, b) => b.date.localeCompare(a.date));
  }
  function save(slug, input, remove = false) {
    const file = path(slug),
      exists = existsSync(file);
    check(
      exists ? input.version === read(slug).version : !input.version && !remove,
      "Slug exists or file changed. Refresh before saving.",
      409,
    );
    const archive = join(
      history,
      slug + "-" + Date.now() + "-" + randomUUID() + ".md",
    );
    if (remove) return renameSync(file, archive);
    const { body, ...meta } = normalize(input);
    if (exists) writeFileSync(archive, readFileSync(file));
    const tmp = file + "." + randomUUID();
    writeFileSync(
      tmp,
      "---\n" + YAML.stringify(meta) + "---\n\n" + body + "\n",
      { flag: "wx" },
    );
    renameSync(tmp, file);
    return read(slug);
  }
  function revisions() {
    return readdirSync(history)
      .flatMap((id) => {
        const match =
          /^([a-z0-9][a-z0-9-]{0,99})-(\d{13})-[a-f0-9-]{36}\.md$/.exec(id);
        return match && lstatSync(join(history, id)).isFile()
          ? [{ id, slug: match[1], time: Number(match[2]) }]
          : [];
      })
      .sort((a, b) => b.time - a.time);
  }
  function revision(id) {
    const record = revisions().find((r) => r.id === id);
    check(record, "Revision not found", 404);
    return parse(record.slug, readFileSync(join(history, id), "utf8"));
  }
  return {
    read,
    list,
    save,
    media,
    revisions,
    revision,
    find: (slug) => (existsSync(path(slug)) ? read(slug) : null),
  };
}
