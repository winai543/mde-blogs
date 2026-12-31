import { createHash, randomBytes } from "node:crypto";
import {
  existsSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, join } from "node:path";
import { check, field } from "./posts.js";

const NAME_RE = /^[a-f0-9]{48}\.(png|jpg|webp)$/;

function detectExt(buf) {
  if (buf.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "png";
  if (buf.subarray(0, 3).toString("hex") === "ffd8ff") return "jpg";
  if (
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
  return "";
}

function imageDimensions(buf, ext) {
  try {
    if (ext === "png" && buf.length >= 24) {
      return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    }
    if (ext === "jpg") {
      let i = 2;
      while (i + 8 < buf.length) {
        if (buf[i] !== 0xff) break;
        const marker = buf[i + 1];
        const len = buf.readUInt16BE(i + 2);
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          return {
            height: buf.readUInt16BE(i + 5),
            width: buf.readUInt16BE(i + 7),
          };
        }
        if (len < 2) break;
        i += 2 + len;
      }
    }
    if (ext === "webp" && buf.length >= 30) {
      const chunk = buf.toString("ascii", 12, 16);
      if (chunk === "VP8X") {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { width: w, height: h };
      }
      if (chunk === "VP8 " && buf.length >= 30) {
        return {
          width: buf.readUInt16LE(26) & 0x3fff,
          height: buf.readUInt16LE(28) & 0x3fff,
        };
      }
      if (chunk === "VP8L" && buf.length >= 25) {
        const bits = buf.readUInt32LE(21);
        return {
          width: (bits & 0x3fff) + 1,
          height: ((bits >> 14) & 0x3fff) + 1,
        };
      }
    }
  } catch {}
  return { width: 0, height: 0 };
}

function cleanLabel(raw) {
  if (!raw) return "";
  return basename(String(raw))
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export function mediaStore({ mediaDir, dataDir, builtinDir = "public/art" }) {
  const metaFile = join(dataDir, "media-meta.json");
  let meta = {};
  if (existsSync(metaFile)) {
    try {
      meta = JSON.parse(readFileSync(metaFile, "utf8")) || {};
    } catch {
      meta = {};
    }
  }

  function persist() {
    writeFileSync(metaFile + ".tmp", JSON.stringify(meta, null, 2) + "\n", {
      mode: 0o600,
    });
    renameSync(metaFile + ".tmp", metaFile);
  }

  function save(buf, { originalName = "", alt = "" } = {}) {
    check(Buffer.isBuffer(buf), "Invalid image");
    const ext = detectExt(buf);
    check(ext, "Choose JPEG, PNG or WebP");
    const sha256 = createHash("sha256").update(buf).digest("hex");

    // Reuse existing file if an identical image was already uploaded
    for (const [existingName, info] of Object.entries(meta)) {
      if (
        info?.sha256 === sha256 &&
        NAME_RE.test(existingName) &&
        existsSync(join(mediaDir, existingName))
      ) {
        return {
          url: "/media/" + existingName,
          name: existingName,
          duplicate: true,
          title: info.title || existingName,
          alt: info.alt || "",
          width: info.width || 0,
          height: info.height || 0,
        };
      }
    }

    const name = randomBytes(24).toString("hex") + "." + ext;
    writeFileSync(join(mediaDir, name), buf);
    const { width, height } = imageDimensions(buf, ext);
    const title = cleanLabel(originalName) || name;
    const altText = field(alt ?? "", 240, true) || cleanLabel(originalName);
    meta[name] = {
      title,
      alt: altText,
      sha256,
      width,
      height,
      uploadedAt: new Date().toISOString(),
    };
    persist();
    return {
      url: "/media/" + name,
      name,
      duplicate: false,
      title,
      alt: altText,
      width,
      height,
    };
  }

  function update(name, input = {}) {
    check(NAME_RE.test(name), "Invalid filename");
    check(existsSync(join(mediaDir, name)), "File not found", 404);
    const current = meta[name] || {};
    const title = field(input.title ?? current.title ?? name, 120);
    const alt = field(input.alt ?? current.alt ?? "", 240, true);
    meta[name] = { ...current, title, alt };
    persist();
    return { name, url: "/media/" + name, ...meta[name] };
  }

  function remove(name) {
    check(NAME_RE.test(name), "Invalid filename");
    const target = join(mediaDir, name);
    check(existsSync(target), "File not found", 404);
    unlinkSync(target);
    if (meta[name]) {
      delete meta[name];
      persist();
    }
  }

  function list(allPosts = [], allPages = []) {
    const findUsage = (url) => [
      ...allPosts
        .filter((p) => p.cover === url || p.body.includes(url))
        .map((p) => ({ kind: "post", slug: p.slug, title: p.title })),
      ...allPages
        .filter((p) => p.cover === url || p.body.includes(url))
        .map((p) => ({ kind: "page", slug: p.slug, title: p.title })),
    ];

    const uploaded = readdirSync(mediaDir)
      .filter((name) => NAME_RE.test(name))
      .map((name) => {
        const filePath = join(mediaDir, name);
        const stat = statSync(filePath);
        const url = "/media/" + name;
        let info = meta[name];
        if (!info) {
          const buf = readFileSync(filePath);
          const ext = name.split(".").pop();
          const dims = imageDimensions(buf, ext);
          info = {
            title: name,
            alt: "",
            sha256: createHash("sha256").update(buf).digest("hex"),
            ...dims,
          };
          meta[name] = info;
        }
        return {
          name,
          url,
          title: info.title || name,
          alt: info.alt || "",
          size: stat.size,
          width: info.width || 0,
          height: info.height || 0,
          modified: stat.mtime.toISOString(),
          builtin: false,
          usedBy: findUsage(url),
        };
      })
      .sort((a, b) => b.modified.localeCompare(a.modified));

    const builtins = existsSync(builtinDir)
      ? readdirSync(builtinDir)
          .filter((name) => /\.(svg|png|jpg|webp)$/i.test(name))
          .sort()
          .map((name) => {
            const stat = statSync(join(builtinDir, name));
            const url = "/art/" + name;
            return {
              name,
              url,
              title: cleanLabel(name),
              alt: cleanLabel(name) + " illustration",
              size: stat.size,
              width: 0,
              height: 0,
              modified: stat.mtime.toISOString(),
              builtin: true,
              usedBy: findUsage(url),
            };
          })
      : [];

    return [...uploaded, ...builtins];
  }

  return { save, update, remove, list };
}
