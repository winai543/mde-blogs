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
import { check, field } from "./posts.js";

export const RESERVED_PAGE_SLUGS = new Set([
  "admin",
  "account",
  "topics",
  "post",
  "posts",
  "api",
  "media",
  "art",
  "assets",
  "theme-preview",
  "robots",
  "sitemap",
  "rss",
]);

export function pageFiles(root) {
  const dir = join(root, "pages");
  const history = join(root, "page-history");
  for (const folder of [dir, history]) mkdirSync(folder, { recursive: true });

  function filePath(slug) {
    check(
      typeof slug === "string" &&
        /^[a-z0-9][a-z0-9-]{0,99}$/.test(slug) &&
        !RESERVED_PAGE_SLUGS.has(slug),
      "Use lowercase letters, numbers and hyphens (avoid reserved system paths)",
    );
    return join(dir, slug + ".md");
  }

  function normalize({
    title,
    description = "",
    cover = "",
    status = "draft",
    showInNav = false,
    showInFooter = false,
    navOrder = 10,
    updated = "",
    body,
  }) {
    check(["draft", "published"].includes(status), "Invalid status");
    check(
      typeof cover === "string" &&
        (!cover ||
          /^\/(art|media)\/[a-zA-Z0-9_-]+\.(svg|webp|jpg|png)$/.test(cover) ||
          /^https:\/\/[^\s]+$/.test(cover)),
      "Use an uploaded image or HTTPS URL",
    );
    const parsedOrder = Number(navOrder);
    check(
      Number.isInteger(parsedOrder) && parsedOrder >= 0 && parsedOrder <= 999,
      "Menu order must be an integer between 0 and 999",
    );
    const dateValue =
      typeof updated === "string" && /^\d{4}-\d\d-\d\d$/.test(updated)
        ? updated
        : new Date().toISOString().slice(0, 10);
    return {
      title: field(title, 180),
      description: field(description ?? "", 500, true),
      cover,
      status,
      showInNav: Boolean(showInNav),
      showInFooter: Boolean(showInFooter),
      navOrder: parsedOrder,
      updated: dateValue,
      body: field(body, 500000),
    };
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

  function read(slug) {
    const file = filePath(slug);
    check(existsSync(file) && lstatSync(file).isFile(), "Page not found", 404);
    return parse(slug, readFileSync(file, "utf8"));
  }

  function find(slug) {
    if (
      typeof slug !== "string" ||
      !/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug) ||
      RESERVED_PAGE_SLUGS.has(slug)
    )
      return null;
    const file = join(dir, slug + ".md");
    if (!existsSync(file) || !lstatSync(file).isFile()) return null;
    try {
      return parse(slug, readFileSync(file, "utf8"));
    } catch {
      return null;
    }
  }

  function list(admin = false) {
    const result = [];
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".md"))) {
      try {
        const page = read(f.slice(0, -3));
        if (admin || page.status === "published") result.push(page);
      } catch (e) {
        console.warn("Skipped page", f, e.message);
      }
    }
    return result.sort(
      (a, b) => a.navOrder - b.navOrder || a.title.localeCompare(b.title),
    );
  }

  function save(slug, input, remove = false) {
    const file = filePath(slug);
    const exists = existsSync(file);
    check(
      exists ? input?.version === read(slug).version : !input?.version && !remove,
      "Slug exists or file changed. Refresh before saving.",
      409,
    );
    const archive = join(
      history,
      "page-" + slug + "-" + Date.now() + "-" + randomUUID() + ".md",
    );
    if (remove) return renameSync(file, archive);
    const { body, ...meta } = normalize({
      ...input,
      updated: new Date().toISOString().slice(0, 10),
    });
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

  return { read, find, list, save };
}
