import { themeCSS, displayMode, googleFontsUrl } from "./themes.js";
import { initializeStaff, staffRoutes } from "./lib/staff.js";
import {
  resolveBaseUrl,
  robotsTxt,
  rssXml,
  seoHead,
  sitemapXml,
} from "./lib/seo.js";
import express from "express";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  statSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { openDatabase } from "./lib/database.js";
import { check, field, files } from "./lib/posts.js";
import { pageFiles } from "./lib/pages.js";

import { memberRoutes } from "./lib/members.js";
import { siteSettings } from "./lib/site-settings.js";

const json = (file) => JSON.parse(readFileSync(file, "utf8"));
export function settings(custom = {}) {
  const base = json("config.example.json");
  for (const key of Object.keys(base))
    if (key in custom)
      base[key] =
        typeof base[key] === "object"
          ? { ...base[key], ...custom[key] }
          : custom[key];
  return base;
}
const token = () => randomBytes(24).toString("hex");
export async function blog(config) {
  const { dataDir, contentDir, site, comments } = config;
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const preferences = siteSettings(config);
  const posts = files(contentDir),
    pages = pageFiles(contentDir),
    db = await openDatabase(config);
  await initializeStaff(db, config);
  const app = express(),
    limits = new Map();
  const REMEMBER_TTL = 30 * 86400000;
  const SLIDING_THRESHOLD = 15 * 86400000;
  await db.sessions.prune();
  const cleanup = setInterval(() => {
    for (const [key, row] of limits) if (row.until < Date.now()) limits.delete(key);
    db.sessions.prune().catch(() => { });
  }, 60000);
  cleanup.unref();
  function limit(req, type, max) {
    const key = type + req.ip;
    if (!limits.has(key) || limits.get(key).until < Date.now())
      limits.set(key, { until: Date.now() + 60000, count: 0 });
    check(++limits.get(key).count <= max, "Please try again in a minute", 429);
  }
  app.disable("x-powered-by");
  if (config.trustProxy) app.set("trust proxy", config.trustProxy);
  app.use((req, res, next) => {
    const hasGa = Boolean(site.analyticsId) && !req.path.startsWith("/admin") && req.path !== "/theme-preview";
    const scriptSrc = hasGa
      ? "script-src 'self' https://www.googletagmanager.com"
      : "script-src 'self'";
    const connectSrc = hasGa
      ? "; connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com"
      : "";
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": `default-src 'self'; ${scriptSrc}; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' https: data: blob:; font-src 'self' data: https://fonts.gstatic.com${connectSrc}; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'`,
    });
    next();
  });
  const cookie = {
    httpOnly: true,
    sameSite: "lax",
    secure: config.secureCookies,
    path: "/",
  };
  app.use(
    "/api",
    async (req, res, next) => {
      res.set("Cache-Control", "no-store");
      check(
        ["GET", "HEAD"].includes(req.method) || req.get("X-Blog") === "1",
        "Forbidden",
        403,
      );
      req.sid = req.headers.cookie?.match(
        /(?:^|; *)blog=([0-9a-f]{48})(?:;|$)/,
      )?.[1];
      const staffSession = await db.sessions.get(req.sid, "staff");
      if (staffSession) {
        const staff = await db.staff.get(staffSession.subjectId);
        if (staff?.status === "active") {
          req.staff = staff;
          req.staffRemember = staffSession.remember;
          if (
            staffSession.remember &&
            staffSession.expiresAt - Date.now() < SLIDING_THRESHOLD
          ) {
            await db.sessions.extend(req.sid, REMEMBER_TTL);
            res.cookie("blog", req.sid, { ...cookie, maxAge: REMEMBER_TTL });
          }
        }
      }
      req.admin = req.staff?.role === "admin";
      req.memberToken = req.headers.cookie?.match(
        /(?:^|; *)member=([0-9a-f]{48})(?:;|$)/,
      )?.[1];
      const session = await db.sessions.get(req.memberToken, "member");
      if (session) {
        const member = await db.members.get(session.subjectId);
        if (member?.status === "active") {
          req.member = member;
          req.memberRemember = session.remember;
          if (
            session.remember &&
            session.expiresAt - Date.now() < SLIDING_THRESHOLD
          ) {
            await db.sessions.extend(req.memberToken, REMEMBER_TTL);
            res.cookie("member", req.memberToken, {
              ...cookie,
              maxAge: REMEMBER_TTL,
            });
          }
        }
      }
      next();
    },
    express.json({ limit: "2mb" }),
  );
  function image(b) {
    check(Buffer.isBuffer(b));
    const ext =
      b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        ? "png"
        : b.subarray(0, 3).toString("hex") === "ffd8ff"
          ? "jpg"
          : b.toString("ascii", 0, 4) === "RIFF" &&
            b.toString("ascii", 8, 12) === "WEBP"
            ? "webp"
            : "";
    check(ext, "Choose JPEG, PNG or WebP");
    const name = token() + "." + ext;
    writeFileSync(join(posts.media, name), b);
    return "/media/" + name;
  }
  const registerMemberAdmin = memberRoutes(app, {
    db,
    config,
    cookie,
    limit,
    image,
  });
  app.get("/api/site", (req, res) => {
    const publishedPages = pages.list(false);
    res.json({
      site,
      theme: preferences.getTheme(),
      pages: publishedPages
        .filter((p) => p.showInNav)
        .map(({ slug, title, navOrder }) => ({ slug, title, navOrder })),
      footerPages: publishedPages
        .filter((p) => p.showInFooter)
        .map(({ slug, title, navOrder }) => ({ slug, title, navOrder })),
      hasAboutPage: Boolean(pages.find("about")),
      comments: comments.enabled,
      requireLogin: comments.requireLogin,
      registration: config.members.registration,
      admin: req.admin,
      staff: req.staff ?? null,
      member: req.member ?? null,
    });
  });
  function publishedPage(slug) {
    const p = pages.read(slug);
    check(p.status === "published", "Page not found", 404);
    return p;
  }
  app.get("/api/pages", (req, res) =>
    res.json(
      pages
        .list(false)
        .map(({ body, version, ...meta }) =>
          req.query.search === "1" ? { ...meta, body } : meta,
        ),
    ),
  );
  app.get("/api/pages/:slug", (req, res) => {
    const { version, ...page } = publishedPage(req.params.slug);
    res.json(page);
  });
  function published(slug) {
    const p = posts.read(slug);
    check(p.status === "published", "Post not found", 404);
    return p;
  }
  function visitorToken(req) {
    return req.headers.cookie?.match(
      /(?:^|; *)visitor=([0-9a-f]{48})(?:;|$)/,
    )?.[1];
  }
  function likerId(req) {
    if (req.member) return "member:" + req.member.id;
    const visitor = visitorToken(req);
    return visitor ? "anon:" + visitor : null;
  }
  app.get("/api/posts", async (req, res) => {
    const [counts, liked] = await Promise.all([
      db.likes.counts(),
      db.likes.byLiker(likerId(req)),
    ]);
    res.json(
      posts
        .list(false)
        .map(({ body, version, writerId, ...meta }) => ({
          ...meta,
          likes: counts.get(meta.slug) ?? 0,
          liked: liked.has(meta.slug),
          ...(req.query.search === "1" ? { body } : { length: body.length }),
        })),
    );
  });
  app.get("/api/posts/:slug", async (req, res) => {
    const { writerId, ...p } = published(req.params.slug);
    const allPublished = posts.list(false);
    const idx = allPublished.findIndex((item) => item.slug === p.slug);
    const summary = (item) =>
      item
        ? {
            slug: item.slug,
            title: item.title,
            topic: item.topic,
            date: item.date,
            cover: item.cover,
            excerpt: item.excerpt,
          }
        : null;
    const prev = summary(allPublished[idx + 1]);
    const next = summary(allPublished[idx - 1]);
    const sameTopic = allPublished.filter(
      (item) => item.slug !== p.slug && item.topic === p.topic,
    );
    const others = allPublished.filter(
      (item) => item.slug !== p.slug && item.topic !== p.topic,
    );
    const related = [...sameTopic, ...others].slice(0, 3).map(summary);
    const [postComments, likes, liked] = await Promise.all([
      comments.enabled ? db.list(p.slug) : [],
      db.likes.count(p.slug),
      db.likes.has(p.slug, likerId(req)),
    ]);
    res.json({
      ...p,
      likes,
      liked,
      comments: postComments,
      prev,
      next,
      related,
    });
  });
  app.get("/api/account/likes", async (req, res) => {
    check(req.member, "Sign in to view liked articles", 401);
    const likedSlugs = await db.likes.byLiker("member:" + req.member.id);
    res.json(
      posts
        .list(false)
        .filter((p) => likedSlugs.has(p.slug))
        .map(({ slug, title, topic, date, cover, excerpt }) => ({
          slug,
          title,
          topic,
          date,
          cover,
          excerpt,
        })),
    );
  });
  app.post("/api/posts/:slug/like", async (req, res) => {
    limit(req, "like", 30);
    const { slug } = published(req.params.slug);
    let liker = likerId(req);
    if (!liker) {
      const visitor = token();
      res.cookie("visitor", visitor, {
        ...cookie,
        sameSite: "lax",
        maxAge: 365 * 24 * 60 * 60 * 1000,
      });
      liker = "anon:" + visitor;
    }
    res.json(await db.likes.toggle(slug, liker));
  });
  app.post("/api/posts/:slug/comments", async (req, res) => {
    check(comments.enabled, "Comments disabled", 403);
    check(!comments.requireLogin || req.member, "Sign in to comment", 401);
    limit(req, "comment", 6);
    const { slug } = published(req.params.slug);
    const status = comments.moderate ? "pending" : "approved";
    await db.add(
      slug,
      req.member?.name ?? field(req.body?.name, 80),
      field(req.body?.body, 3000),
      status,
      req.member?.id,
    );
    res.status(201).json({ status });
  });
  staffRoutes(app, { db, limit, cookie });
  app.use("/api/admin", (req, res, next) => {
    if (req.admin || /^\/(posts|history|media)(?:\/|$)/.test(req.path))
      return next();
    check(false, "Administrator access required", 403);
  });
  registerMemberAdmin();
  app.get("/api/admin/settings", (req, res) => res.json(preferences.get()));
  app.put("/api/admin/settings", (req, res) =>
    res.json(preferences.update(req.body)),
  );
  app.put("/api/admin/theme", (req, res) =>
    res.json(preferences.updateTheme(req.body)),
  );
  app.get("/api/admin/pages", (req, res) => res.json(pages.list(true)));
  app.put("/api/admin/pages/:slug", (req, res) =>
    res.json(pages.save(req.params.slug, req.body ?? {})),
  );
  app.delete("/api/admin/pages/:slug", (req, res) => {
    const page = pages.read(req.params.slug);
    pages.save(page.slug, req.body ?? {}, true);
    res.json({ ok: true });
  });
  function own(req, post) {
    return req.admin || post.writerId === req.staff.id;
  }
  app.get("/api/admin/history", (req, res) => {
    const revisions = posts.revisions();
    if (req.admin) return res.json(revisions);
    const owned = new Set(
      posts
        .list(true)
        .filter((p) => own(req, p))
        .map((p) => p.slug),
    );
    res.json(
      revisions.filter(
        (revision) =>
          owned.has(revision.slug) && own(req, posts.revision(revision.id)),
      ),
    );
  });
  app.get("/api/admin/history/:id", (req, res) => {
    const revision = posts.revision(req.params.id);
    check(
      req.admin || (own(req, revision) && own(req, posts.read(revision.slug))),
      "Revision not found",
      404,
    );
    res.json(revision);
  });
  app.get("/api/admin/posts", async (req, res) => {
    const counts = await db.likes.counts();
    res.json(
      posts
        .list(true)
        .filter((p) => own(req, p))
        .map((p) => ({ ...p, likes: counts.get(p.slug) ?? 0 })),
    );
  });
  app.put("/api/admin/posts/:slug", async (req, res) => {
    const slug = req.params.slug;
    const { writerId: requestedOwner, ...input } = req.body ?? {};
    let assigned;
    if (req.admin && requestedOwner) {
      assigned = await db.staff.get(requestedOwner);
      check(assigned, "Writer not found", 400);
    }
    const current = posts.find(slug);
    if (!req.admin) {
      check(!current || own(req, current), "Post not found", 404);
      check(
        req.staff.can_publish ||
        (input.status === "draft" && current?.status !== "published"),
        "Only an administrator can change or publish this post",
        403,
      );
      input.author = req.staff.name;
      input.writerId = req.staff.id;
    } else {
      input.writerId =
        requestedOwner === undefined ? current?.writerId : assigned?.id;
    }
    res.json(posts.save(slug, input));
  });
  app.delete("/api/admin/posts/:slug", (req, res) => {
    const post = posts.read(req.params.slug);
    check(own(req, post), "Post not found", 404);
    check(
      req.admin || req.staff.can_publish || post.status !== "published",
      "Only an administrator can archive this post",
      403,
    );
    posts.save(post.slug, req.body, true);
    res.json({ ok: true });
  });
  app.get("/api/admin/comments", async (req, res) => res.json(await db.list()));
  app.patch("/api/admin/comments/:id", async (req, res) => {
    const { status } = req.body;
    check(
      ["approved", "pending", "delete"].includes(status) &&
      /^\d+$/.test(req.params.id),
    );
    await db.update(Number(req.params.id), status);
    res.json({ ok: true });
  });
  app.get("/api/admin/media", (req, res) => {
    const allPosts = posts.list(true);
    const allPages = pages.list(true);
    const files = readdirSync(posts.media)
      .filter((name) => /^[a-f0-9]{48}\.(png|jpg|webp)$/.test(name))
      .map((name) => {
        const stat = statSync(join(posts.media, name));
        const url = "/media/" + name;
        const usedBy = [
          ...allPosts
            .filter((p) => p.cover === url || p.body.includes(url))
            .map((p) => p.title),
          ...allPages
            .filter((p) => p.cover === url || p.body.includes(url))
            .map((p) => p.title),
        ];
        return {
          name,
          url,
          size: stat.size,
          modified: stat.mtime.toISOString(),
          usedBy,
        };
      })
      .sort((a, b) => b.modified.localeCompare(a.modified));
    res.json(files);
  });
  app.delete("/api/admin/media/:name", (req, res) => {
    check(req.admin, "Administrator access required", 403);
    const name = req.params.name;
    check(/^[a-f0-9]{48}\.(png|jpg|webp)$/.test(name), "Invalid filename");
    const target = join(posts.media, name);
    check(existsSync(target), "File not found", 404);
    unlinkSync(target);
    res.json({ ok: true });
  });
  app.post(
    "/api/admin/media",
    express.raw({ type: "image/*", limit: "6mb" }),
    (req, res) => {
      res.json({ url: image(req.body) });
    },
  );
  app.use("/api", (req, res) => res.status(404).json({ error: "Not found" }));
  app.use(
    "/media",
    express.static(posts.media, { index: false, fallthrough: false }),
  );
  app.get("/robots.txt", (req, res) => {
    res.type("text/plain; charset=utf-8").send(robotsTxt(resolveBaseUrl(site, req)));
  });
  app.get("/sitemap.xml", (req, res) => {
    res
      .type("application/xml; charset=utf-8")
      .send(
        sitemapXml(
          resolveBaseUrl(site, req),
          posts.list(false),
          pages.list(false),
        ),
      );
  });
  app.get("/rss.xml", (req, res) => {
    res
      .type("application/rss+xml; charset=utf-8")
      .send(rssXml(site, resolveBaseUrl(site, req), posts.list(false)));
  });
  function sendSpaHtml(req, res, { post = null, page = null } = {}) {
    const preview = req.path === "/theme-preview";
    const themed = req.path !== "/admin";
    const noindex = ["/admin", "/account", "/theme-preview"].includes(
      req.path,
    );
    if (preview) {
      const policy = res.get("Content-Security-Policy");
      res.set(
        "Content-Security-Policy",
        policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
      );
      res.set("Cache-Control", "no-store");
    }
    if (noindex) res.set("X-Robots-Tag", "noindex");
    const theme = preferences.getTheme();
    const preference = req.headers.cookie?.match(
      /(?:^|; *)readingTheme=(light|dark|system)(?:;|$)/,
    )?.[1];
    const mode = displayMode(theme, preference);
    const topics =
      req.path === "/topics"
        ? [...new Set(posts.list(false).map((item) => item.topic))]
        : [];
    const meta = seoHead({
      site,
      theme,
      mode,
      route: req.path,
      post,
      page,
      topics,
      baseUrl: resolveBaseUrl(site, req),
      noindex,
    });
    const lang = (site.locale || "en").replace(/[^a-zA-Z0-9-]/g, "");
    let html = readFileSync("dist/index.html", "utf8")
      .replace('<html lang="en">', `<html lang="${lang}">`)
      .replace("<title>MDE Blogs</title>", () => meta);
    if (themed) {
      res.vary("Cookie");
      const fontsHref = googleFontsUrl(theme);
      const fontLinks = fontsHref
        ? `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link id="site-fonts" rel="stylesheet" href="${fontsHref}">`
        : "";
      const gaScript =
        !preview && site.analyticsId
          ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(site.analyticsId)}"></script>`
          : "";
      html = html
        .replace(
          "<html ",
          `<html class="public-theme" data-theme-mode="${mode}" `,
        )
        .replace(
          "</head>",
          () =>
            `${fontLinks}<style id="site-theme">${themeCSS(theme)}</style>${gaScript}</head>`,
        );
    }
    res.type("html").send(html);
  }
  app.get(
    [
      "/",
      "/admin",
      "/about",
      "/topics",
      "/account",
      "/post/:slug",
      "/theme-preview",
    ],
    (req, res) => {
      const post = req.params.slug ? published(req.params.slug) : null;
      const customAbout =
        req.path === "/about" ? pages.find("about") : null;
      if (customAbout && customAbout.status !== "published")
        return res.status(404).type("text/plain").send("Page not found");
      const page = customAbout ?? null;
      sendSpaHtml(req, res, { post, page });
    },
  );
  app.get("/:slug", (req, res, next) => {
    const page = pages.find(req.params.slug);
    if (!page || page.status !== "published") return next();
    sendSpaHtml(req, res, { page });
  });
  app.use(express.static("dist"));
  app.use((err, req, res, next) => {
    const code = err.status || 500;
    if (code === 500) console.error(err);
    res
      .status(code)
      .json({ error: code === 500 ? "Server error" : err.message });
  });
  return {
    app,
    close: () => {
      clearInterval(cleanup);
      return db.close();
    },
  };
}
if (import.meta.main || process.argv[1] === import.meta.filename) {
  const config = settings(existsSync("config.json") ? json("config.json") : {});
  if (process.env.DB_DRIVER) config.database.driver = process.env.DB_DRIVER;
  const { app, close } = await blog(config);
  const host = process.env.HOST || "127.0.0.1";
  const server = app.listen(Number(process.env.PORT || 3000), host, (error) => {
    if (error) {
      console.error(error.message);
      process.exitCode = 1;
      return close();
    }
    console.log("MDE Blogs http://" + host + ":" + server.address().port);
  });
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () => server.close(close));
}
