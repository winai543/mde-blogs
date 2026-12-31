import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blog, settings } from "./server.js";
import { once } from "node:events";

for (const driver of ["sqlite", "postgres", "mysql"]) {
  const url = process.env["TEST_" + driver.toUpperCase()];
  test(
    driver + " publishing and moderation",
    { skip: driver !== "sqlite" && !url },
    async (t) => {
      const dir = mkdtempSync(join(tmpdir(), "blog-"));
      const { app, close } = await blog(
        settings({ dataDir: dir, contentDir: dir, database: { driver, url } }),
      );
      const server = app.listen(0, "127.0.0.1");
      await once(server, "listening");
      t.after(async () => {
        server.close();
        await close();
        rmSync(dir, { recursive: true, force: true });
      });
      const cookies = new Map();
      async function request(path, method = "GET", data, status = 200) {
        const r = await fetch(
          "http://127.0.0.1:" + server.address().port + "/api/" + path,
          {
            method,
            body: JSON.stringify(data),
            headers: {
              cookie: [...cookies.values()].join("; "),
              "X-Blog": "1",
              "Content-Type": "application/json",
            },
          },
        );
        const body = await r.json();
        assert.equal(r.status, status, JSON.stringify(body));
        if (r.headers.has("set-cookie")) {
          const cookie = r.headers.get("set-cookie").split(";")[0];
          cookies.set(cookie.split("=")[0], cookie);
        }
        return body;
      }
      const slug = "test-" + Date.now(),
        admin = "admin/posts/" + slug,
        post = "posts/" + slug;
      await request("admin/posts", "GET", undefined, 401);
      await request("login", "POST", {
        password:
          process.env.ADMIN_PASSWORD ||
          readFileSync(join(dir, "admin-password"), "utf8"),
      });
      const draft = await request(admin, "PUT", {
        title: "ไทย",
        topic: "Test",
        author: "A",
        date: "2026-01-01",
        excerpt: "Hello",
        status: "draft",
        body: "## Hello",
      });
      await request(post, "GET", undefined, 404);
      const published = await request(admin, "PUT", {
        ...draft,
        status: "published",
      });
      await request(admin, "PUT", draft, 409);
      const guestLike = await request(post + "/like", "POST", {});
      assert.deepEqual(guestLike, { liked: true, count: 1 });
      assert.equal((await request(post)).likes, 1);
      assert.equal((await request(post)).liked, true);
      assert.equal(
        (await request("posts")).find((x) => x.slug === slug).likes,
        1,
      );
      const guestUnlike = await request(post + "/like", "POST", {});
      assert.deepEqual(guestUnlike, { liked: false, count: 0 });
      await request(
        post + "/comments",
        "POST",
        { name: "Jane", body: "สวัสดี 🎉" },
        201,
      );
      assert.equal((await request(post)).comments.length, 0);
      const item = (await request("admin/comments")).find(
        (x) => x.post === slug,
      );
      const path = "admin/comments/" + item.id;
      await request(path, "PATCH", { status: "approved" });
      assert.equal((await request(post)).comments[0].body, "สวัสดี 🎉");
      await request(path, "PATCH", { status: "delete" });
      assert.equal((await request(post)).comments.length, 0);
      const preferences = await request("admin/settings");
      const originalTheme = (await request("site")).theme;
      await request(
        "admin/theme",
        "PUT",
        { ...originalTheme, light: { accent: "red;" } },
        400,
      );
      await request(
        "admin/theme",
        "PUT",
        { ...originalTheme, light: { text: "#ffffff" } },
        400,
      );
      const updatedTheme = await request("admin/theme", "PUT", {
        ...originalTheme,
        preset: "forest",
        mode: "dark",
        heading: "Noto Serif Thai",
        body: "IBM Plex Sans Thai",
        fontSize: "large",
      });
      await request(
        "admin/theme",
        "PUT",
        { ...originalTheme, heading: "BadFont;}</style>" },
        400,
      );
      assert.equal((await request("site")).theme.preset, "forest");
      assert.equal((await request("site")).theme.heading, "Noto Serif Thai");
      preferences.comments.requireLogin = true;
      preferences.site.timezone = "Asia/Bangkok";
      preferences.site.url = "https://blog.example.test";
      preferences.site.analyticsId = "<script>";
      await request("admin/settings", "PUT", preferences, 400);
      preferences.site.analyticsId = "G-TEST123456";
      await request("admin/settings", "PUT", preferences);
      assert.deepEqual(
        JSON.parse(readFileSync(join(dir, "site-settings.json"), "utf8")).theme,
        updatedTheme,
      );
      const base = "http://127.0.0.1:" + server.address().port;
      const postRes = await fetch(base + "/post/" + slug);
      assert.match(
        postRes.headers.get("content-security-policy"),
        /https:\/\/www\.googletagmanager\.com/,
      );
      const postHtml = await postRes.text();
      assert.match(
        postHtml,
        /https:\/\/www\.googletagmanager\.com\/gtag\/js\?id=G-TEST123456/,
      );
      const adminHtml = await (await fetch(base + "/admin")).text();
      assert.doesNotMatch(adminHtml, /googletagmanager\.com/);
      assert.match(postHtml, /rel="canonical" href="https:\/\/blog\.example\.test\/post\//);
      assert.match(postHtml, /property="og:type" content="article"/);
      assert.match(postHtml, /name="twitter:card"/);
      assert.match(postHtml, /\/og-default\.png"/);
      assert.match(postHtml, /application\/ld\+json/);
      assert.match(postHtml, /"BlogPosting"/);
      assert.match(postHtml, /name="theme-color"/);
      assert.match(
        postHtml,
        /https:\/\/fonts\.googleapis\.com\/css2\?family=Noto\+Serif\+Thai/,
      );
      const robots = await (await fetch(base + "/robots.txt")).text();
      assert.match(robots, /Sitemap: https:\/\/blog\.example\.test\/sitemap\.xml/);
      const sitemap = await (await fetch(base + "/sitemap.xml")).text();
      assert.match(sitemap, new RegExp(`/post/${slug}</loc>`));
      const rss = await (await fetch(base + "/rss.xml")).text();
      assert.match(rss, /<rss version="2\.0"/);
      assert.match(rss, new RegExp(`/post/${slug}</link>`));
      await request(
        "admin/pages/admin",
        "PUT",
        { title: "Blocked", status: "published", body: "Nope" },
        400,
      );
      const draftPage = await request("admin/pages/contact", "PUT", {
        title: "Contact Us",
        description: "Get in touch with us.",
        status: "draft",
        showInNav: true,
        showInFooter: true,
        navOrder: 5,
        body: "## Reach out\nEmail us anytime.",
      });
      await request("pages/contact", "GET", undefined, 404);
      const publishedPage = await request("admin/pages/contact", "PUT", {
        ...draftPage,
        status: "published",
      });
      const siteWithPage = await request("site");
      assert.equal(
        siteWithPage.pages.some((p) => p.slug === "contact"),
        true,
      );
      assert.equal(
        siteWithPage.footerPages.some((p) => p.slug === "contact"),
        true,
      );
      assert.equal(
        (await request("pages?search=1")).some(
          (p) => p.slug === "contact" && p.body.includes("Reach out"),
        ),
        true,
      );
      const draftAbout = await request("admin/pages/about", "PUT", {
        title: "About Us",
        status: "draft",
        showInNav: false,
        body: "Draft about page",
      });
      assert.equal((await request("site")).hasAboutPage, true);
      assert.equal((await fetch(base + "/about")).status, 404);
      await request("admin/pages/about", "DELETE", {
        version: draftAbout.version,
      });
      assert.equal((await request("pages/contact")).title, "Contact Us");
      const pageHtml = await (await fetch(base + "/contact")).text();
      assert.match(pageHtml, /Contact Us · /);
      assert.match(
        pageHtml,
        /rel="canonical" href="https:\/\/blog\.example\.test\/contact"/,
      );
      assert.match(pageHtml, /"WebPage"/);
      const sitemapWithPage = await (await fetch(base + "/sitemap.xml")).text();
      assert.match(sitemapWithPage, /\/contact<\/loc>/);
      await request("admin/pages/contact", "DELETE", {
        version: publishedPage.version,
      });
      await request("pages/contact", "GET", undefined, 404);
      await request(
        post + "/comments",
        "POST",
        { name: "Guest", body: "Blocked" },
        401,
      );
      await request("account/register", "POST", {
        name: "สมาชิก",
        email: slug + "@example.test",
        password: "test-member-password",
      });
      const memberLike = await request(post + "/like", "POST", {});
      assert.deepEqual(memberLike, { liked: true, count: 1 });
      assert.equal((await request(post)).liked, true);
      const likedList = await request("account/likes");
      assert.equal(likedList.some((item) => item.slug === slug), true);
      const pngBytes = Buffer.from(
        "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
        "hex",
      );
      const uploadRes = await fetch(base + "/api/admin/media", {
        method: "POST",
        headers: {
          cookie: [...cookies.values()].join("; "),
          "X-Blog": "1",
          "X-Media-Name": encodeURIComponent("hero-banner.png"),
          "Content-Type": "image/png",
        },
        body: pngBytes,
      });
      assert.equal(uploadRes.status, 200);
      const uploaded = await uploadRes.json();
      assert.equal(uploaded.duplicate, false);
      assert.equal(uploaded.width, 1);
      assert.equal(uploaded.height, 1);
      assert.equal(uploaded.title, "hero banner");
      // Uploading the exact same image again deduplicates and reuses the URL
      const dupRes = await fetch(base + "/api/admin/media", {
        method: "POST",
        headers: {
          cookie: [...cookies.values()].join("; "),
          "X-Blog": "1",
          "Content-Type": "image/png",
        },
        body: pngBytes,
      });
      const dupBody = await dupRes.json();
      assert.equal(dupBody.duplicate, true);
      assert.equal(dupBody.url, uploaded.url);
      const mediaName = uploaded.url.slice("/media/".length);
      const patchedMedia = await request("admin/media/" + mediaName, "PATCH", {
        title: "Hero Cover",
        alt: "Warm editorial hero illustration",
      });
      assert.equal(patchedMedia.title, "Hero Cover");
      assert.equal(patchedMedia.alt, "Warm editorial hero illustration");
      assert.equal(
        (await request("admin/media")).some(
          (m) => m.name === mediaName && m.alt === "Warm editorial hero illustration",
        ),
        true,
      );
      await request("admin/media/" + mediaName, "DELETE", {});
      assert.equal(
        (await request("admin/media")).some((m) => m.name === mediaName),
        false,
      );
      await request(
        post + "/comments",
        "POST",
        { name: "Ignored", body: "Member comment" },
        201,
      );
      const comment = (await request("admin/comments")).find(
        (c) => c.post === slug,
      );
      assert.equal(comment.name, "สมาชิก");
      await request("admin/comments/" + comment.id, "PATCH", {
        status: "delete",
      });
      const writer = await request(
        "admin/writers",
        "POST",
        {
          username: slug,
          name: "นักเขียน",
          password: "test-writer-password",
        },
        201,
      );
      const adminCookie = cookies.get("blog");
      cookies.delete("blog");
      await request("login", "POST", {
        username: slug,
        password: "test-writer-password",
      });
      await request("admin/settings", "GET", undefined, 403);
      await request("admin/theme", "PUT", originalTheme, 403);
      assert.equal((await request("admin/posts")).length, 0);
      await request(admin, "PUT", published, 404);
      const writerPost = await request(admin + "-writer", "PUT", {
        ...draft,
        version: undefined,
      });
      assert.equal(writerPost.writerId, writer.id);
      assert.equal(writerPost.author, "นักเขียน");
      await request(
        admin + "-writer",
        "PUT",
        { ...writerPost, status: "published" },
        403,
      );
      await request(admin + "-writer", "DELETE", writerPost);
      const writerCookie = cookies.get("blog");
      cookies.set("blog", adminCookie);
      await request("admin/writers/" + writer.id, "PATCH", {
        name: writer.name,
        status: "suspended",
      });
      cookies.set("blog", writerCookie);
      await request("admin/posts", "GET", undefined, 401);
      cookies.set("blog", adminCookie);
      await request(admin, "DELETE", published);
      assert.equal(
        readdirSync(join(dir, "history")).filter(
          (file) => !file.startsWith(slug + "-writer-"),
        ).length,
        2,
      );
      const revisions = await request("admin/history");
      const old = await request(
        "admin/history/" +
          revisions.find((revision) => revision.slug === slug).id,
      );
      assert.equal(old.slug, slug);
      await request(admin, "PUT", {
        ...old,
        status: "draft",
        version: undefined,
      });
      await request(post, "GET", undefined, 404);
      await request("logout", "POST", {});
      await request("admin/comments", "GET", undefined, 401);
    },
  );
}

test("persistent sessions survive server restart and respect remember flag", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "blog-session-"));
  const cfg = settings({
    dataDir: dir,
    contentDir: dir,
    database: { driver: "sqlite" },
  });
  let instance = await blog(cfg);
  let server = instance.app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    server.close();
    await instance.close();
    rmSync(dir, { recursive: true, force: true });
  });
  const password = readFileSync(join(dir, "admin-password"), "utf8").trim();
  const url = () => "http://127.0.0.1:" + server.address().port + "/api/";

  const resSession = await fetch(url() + "login", {
    method: "POST",
    headers: { "X-Blog": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password, remember: false }),
  });
  assert.equal(resSession.status, 200);
  const sessionCookieHeader = resSession.headers.get("set-cookie");
  assert.doesNotMatch(sessionCookieHeader, /Max-Age=/i);

  const resRemember = await fetch(url() + "login", {
    method: "POST",
    headers: { "X-Blog": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password, remember: true }),
  });
  assert.equal(resRemember.status, 200);
  const rememberHeader = resRemember.headers.get("set-cookie");
  assert.match(rememberHeader, /Max-Age=2592000/i);
  const blogCookie = rememberHeader.split(";")[0];

  // Restart the server completely on the same data directory
  server.close();
  await instance.close();
  instance = await blog(cfg);
  server = instance.app.listen(0, "127.0.0.1");
  await once(server, "listening");

  const afterRestart = await fetch(url() + "site", {
    headers: { cookie: blogCookie },
  });
  const siteState = await afterRestart.json();
  assert.equal(siteState.admin, true);
  assert.equal(siteState.staff.username, "admin");
});
