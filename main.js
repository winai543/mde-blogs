import "@fontsource-variable/noto-sans-thai";
import "./style.css";
import "./account.css";
import "./public-theme.css";
import {
  defaultTheme,
  themeCSS,
  themeColor,
  googleFontsUrl,
  resolvedMode,
  validateTheme,
} from "./themes.js";
import {
  account,
  adminMedia,
  adminMembers,
  adminSettings,
  adminWriters,
  staffPassword,
  workspaceSignIn,
  avatar,
  dashboard,
  submit,
} from "./account.js";
import { dateInZone } from "./calendar.js";
import {
  createElement,
  Search,
  UserRound,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Clock,
  Feather,
  X,
  LayoutGrid,
  List,
  Menu,
  Sun,
  Moon,
  Monitor,
  Heart,
  Share2,
  Link2,
  Check,
  Rss,
} from "lucide";
const $ = (s) => document.querySelector(s),
  main = $("main"),
  dialog = $("dialog");
const icon = (i, size = 18) =>
  createElement(i, {
    width: size,
    height: size,
    "stroke-width": 1.8,
    "aria-hidden": "true",
  }).outerHTML;
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
let timer;
function notice(msg) {
  const n = $("#notice");
  n.textContent = msg;
  n.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (n.hidden = true), 4200);
}
window.onunhandledrejection = (e) => notice(e.reason.message);
async function api(path, method = "GET", payload) {
  const file = payload instanceof File;
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "X-Blog": "1",
      ...(file && payload.name
        ? { "X-Media-Name": encodeURIComponent(payload.name) }
        : {}),
      ...(!file && { "Content-Type": "application/json" }),
    },
    body: file ? payload : JSON.stringify(payload),
  });
  const result = await r.json();
  if (!r.ok) {
    if (r.status === 401 && path.startsWith("admin/"))
      throw Error("Session expired. Sign in on a second tab and save again.");
    throw Error(result.error);
  }
  return result;
}
const state = await api("site"),
  { site } = state;
const params = new URLSearchParams(location.search);
const themePreview = location.pathname === "/theme-preview";
const page = params.get("page") || "/";
const route = themePreview
  ? ["/", "/topics", "/about", "/account"].includes(page) ||
    /^\/post\/[a-z0-9][a-z0-9-]{0,99}$/.test(page) ||
    /^\/[a-z0-9][a-z0-9-]{0,99}$/.test(page)
    ? page
    : "/"
  : location.pathname.replace(/\/$/, "") || "/";
if (!themePreview && route !== "/admin" && site.analyticsId) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", site.analyticsId);
}
let activeTheme = state.theme ?? defaultTheme;
const deviceTheme = matchMedia("(prefers-color-scheme: dark)");
const appearanceMode = () =>
  document.documentElement.dataset.themeMode || activeTheme.mode;
const actualMode = () => resolvedMode(appearanceMode(), deviceTheme.matches);
let refreshHome;
let refreshArticle;
function syncThemeColor() {
  const metaTheme = $('meta[name="theme-color"]');
  if (metaTheme) metaTheme.content = themeColor(activeTheme, actualMode());
}
function applyAppearance(mode) {
  document.documentElement.dataset.themeMode = mode;
  syncThemeColor();
  const button = $("#appearance");
  if (button) {
    const name = { light: "Light", dark: "Dark", system: "Follow device" }[
      mode
    ];
    button.innerHTML = icon({ light: Sun, dark: Moon, system: Monitor }[mode]);
    button.setAttribute("aria-label", `Appearance: ${name}. Change appearance`);
    button.title = `Appearance: ${name}`;
  }
  refreshArticle?.();
}
function syncGoogleFonts(theme) {
  const href = googleFontsUrl(theme);
  let link = $("#site-fonts");
  if (!href) {
    link?.remove();
    return;
  }
  if (!link) {
    link = document.createElement("link");
    link.id = "site-fonts";
    link.rel = "stylesheet";
    document.head.appendChild(link);
  }
  if (link.href !== href) link.href = href;
}
if (themePreview) {
  window.addEventListener("message", (event) => {
    if (
      event.origin !== location.origin ||
      event.source !== window.parent ||
      event.data?.type !== "mde-theme-preview"
    )
      return;
    if (!["light", "dark"].includes(event.data.mode)) return;
    try {
      activeTheme = validateTheme(event.data.theme);
    } catch {
      return;
    }
    syncGoogleFonts(activeTheme);
    $("#site-theme").textContent = themeCSS(activeTheme);
    applyAppearance(event.data.mode);
    refreshHome?.();
  });
  document.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );
  document.addEventListener(
    "click",
    (event) => {
      if (
        event.target.closest("a, #member-logout, #add-avatar, #remove-avatar")
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true,
  );
}
deviceTheme.addEventListener("change", () => {
  if (appearanceMode() === "system") {
    syncThemeColor();
    refreshArticle?.();
  }
});
const navPages = state.pages ?? [];
const footerPages = state.footerPages ?? [];
const navItems = [
  ["/", "Home"],
  ["/topics", "Topics"],
  ...navPages.map((p) => ["/" + p.slug, p.title]),
  ...(!state.hasAboutPage ? [["/about", "About"]] : []),
];
const logo = `<a class="logo" href="/"><img src="/mark.svg" width="33" alt=""><span>${esc(site.name)}</span></a>`;
$("header").innerHTML = `<div class="wrap row">${logo}<nav>${navItems
  .map(
    ([p, n]) =>
      `<a class="${route === p ? "current" : ""}" href="${p}">${esc(n)}</a>`,
  )
  .join(
    "",
  )}</nav><button id="search" aria-label="Search posts">${icon(Search, 21)}</button>${state.staff && route !== "/admin" && !themePreview ? '<a class="btn workspace-link" href="/admin">Workspace</a>' : ""}<a class="account-link btn" href="/account">${state.member ? avatar(state.member, esc) : icon(UserRound)} <span>${state.member ? "Account" : "Sign in"}</span></a>${route !== "/admin" && !themePreview && activeTheme.allowSwitch ? '<button id="appearance" class="appearance" type="button"></button>' : ""}<button id="menu" aria-label="Menu">${icon(Menu)}</button></div>`;
$("footer").innerHTML =
  `<div class="wrap row"><span>© ${new Date().getFullYear()} ${esc(site.name)}</span><div class="row footer-links">${footerPages.map((p) => `<a href="/${p.slug}">${esc(p.title)}</a>`).join("")}<a href="/rss.xml" aria-label="RSS Feed">${icon(Rss, 15)} RSS</a><a href="https://github.com/winai543/mde">Powered by MDE ↗</a><a href="/admin">Admin</a></div></div>`;
$("#menu").onclick = () => $("nav").classList.toggle("open");
if ($("#appearance")) {
  applyAppearance(appearanceMode());
  $("#appearance").onclick = () => {
    const modes = ["light", "dark", "system"];
    const mode = modes[(modes.indexOf(appearanceMode()) + 1) % modes.length];
    document.cookie = `readingTheme=${mode}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    applyAppearance(mode);
  };
}
const date = (d) =>
  new Date(d).toLocaleDateString(site.locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
const timestamp = (value) =>
  new Intl.DateTimeFormat(site.locale, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: site.timezone,
  }).format(new Date(value));
const meta = (p) =>
  `<div class="meta">${date(p.date)} <i></i> ${icon(Clock, 15)} ${Math.max(1, Math.ceil((p.length ?? p.body.length) / 1050))} min read${p.likes ? ` <i></i> <span class="meta-likes">${icon(Heart, 14)} ${p.likes}</span>` : ""}</div>`;
const cover = (p) =>
  `<img class="cover" src="${esc(p.cover || "/art/form.svg")}" alt="">`;
const url = (p) => "/post/" + p.slug;
const tag = (p) => `<span class="tag">${esc(p.topic)}</span>`;
const title = (t) => (document.title = t + " · " + site.name);
const empty = (t) => `<p class="empty">${esc(t)}</p>`;
$("#search").onclick = async () => {
  dialog.innerHTML = `<div class="row">${icon(Search)}<input placeholder="Search articles and pages…" aria-label="Search articles and pages"><button aria-label="Close">${icon(X)}</button></div><section></section>`;
  dialog.showModal();
  dialog.querySelector("button").onclick = () => dialog.close();
  const [posts, pages] = await Promise.all([
    api("posts?search=1"),
    api("pages?search=1"),
  ]);
  const input = dialog.querySelector("input");
  input.oninput = () => {
    const q = input.value.trim().toLowerCase();
    const postMatches = posts
      .filter((p) =>
        [p.title, p.topic, p.excerpt, p.body, p.author]
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
      .map(
        (p) =>
          `<a class="entry" href="${url(p)}">${esc(p.title)} ${icon(ArrowUpRight)}</a>`,
      );
    const pageMatches = pages
      .filter((p) =>
        [p.title, p.slug, p.description, p.body]
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
      .map(
        (p) =>
          `<a class="entry" href="/${p.slug}"><span>${esc(p.title)}</span> <span class="pill">Page</span> ${icon(ArrowUpRight)}</a>`,
      );
    dialog.querySelector("section").innerHTML =
      [...postMatches, ...pageMatches].join("") || empty("No results found");
  };
  input.oninput();
};
document.addEventListener("keydown", (e) => {
  if (
    e.key === "/" &&
    !e.target.isContentEditable &&
    !e.defaultPrevented &&
    !e.ctrlKey &&
    !e.metaKey &&
    !["INPUT", "TEXTAREA"].includes(e.target.tagName)
  ) {
    e.preventDefault();
    $("#search").click();
  }
});
function topicsPage(posts) {
  title("Topics");
  const groups = new Map();
  for (const post of posts) {
    if (!groups.has(post.topic)) groups.set(post.topic, []);
    groups.get(post.topic).push(post);
  }
  const list = [...groups.entries()].map(([name, items]) => ({
    name,
    items,
    latest: items[0],
    likes: items.reduce((sum, item) => sum + (item.likes ?? 0), 0),
  }));
  main.innerHTML = `<section class="topics-head">
    <div><div class="eyebrow">${icon(Feather, 16)} Browse by subject</div><h1>Topics</h1><p>${list.length} ${list.length === 1 ? "topic" : "topics"} · ${posts.length} published ${posts.length === 1 ? "article" : "articles"}</p></div>
    <div class="topics-controls">
      <div class="topics-search">${icon(Search, 17)}<input type="search" id="topic-filter" placeholder="Filter topics…" aria-label="Filter topics"></div>
      <select id="topic-sort" aria-label="Sort topics">
        <option value="count">Most articles</option>
        <option value="latest">Latest updated</option>
        <option value="name">A–Z</option>
      </select>
    </div>
  </section><section id="topics-grid" class="topics-grid"></section>`;
  const grid = $("#topics-grid");
  const filterInput = $("#topic-filter");
  const sortSelect = $("#topic-sort");
  function drawTopics() {
    const q = filterInput.value.trim().toLowerCase();
    const sorted = list
      .filter(
        (t) =>
          !q ||
          t.name.toLowerCase().includes(q) ||
          t.items.some((item) => item.title.toLowerCase().includes(q)),
      )
      .sort((a, b) => {
        if (sortSelect.value === "latest")
          return b.latest.date.localeCompare(a.latest.date);
        if (sortSelect.value === "name") return a.name.localeCompare(b.name);
        return (
          b.items.length - a.items.length ||
          b.latest.date.localeCompare(a.latest.date)
        );
      });
    grid.innerHTML =
      sorted
        .map(
          (t) => `<article class="topic-card surface">
        <a class="topic-cover" href="/?topic=${encodeURIComponent(t.name)}">
          <img src="${esc(t.latest.cover || "/art/form.svg")}" alt="" loading="lazy">
          <span class="topic-count">${t.items.length} ${t.items.length === 1 ? "article" : "articles"}</span>
        </a>
        <div class="topic-body">
          <div class="topic-meta"><span>Updated ${date(t.latest.date)}</span>${t.likes ? `<span class="meta-likes">${icon(Heart, 13)} ${t.likes}</span>` : ""}</div>
          <a class="topic-title" href="/?topic=${encodeURIComponent(t.name)}"><h2>${esc(t.name)}</h2></a>
          ${t.latest.excerpt ? `<p class="topic-excerpt">${esc(t.latest.excerpt)}</p>` : ""}
          <ul class="topic-articles">${t.items
            .slice(0, 3)
            .map(
              (item) =>
                `<li><a href="${url(item)}"><span>${esc(item.title)}</span>${icon(ArrowUpRight, 15)}</a></li>`,
            )
            .join("")}</ul>
          <a class="topic-more" href="/?topic=${encodeURIComponent(t.name)}">Explore ${esc(t.name)} ${icon(ArrowRight, 16)}</a>
        </div>
      </article>`,
        )
        .join("") || empty("No matching topics found.");
  }
  filterInput.oninput = sortSelect.onchange = drawTopics;
  drawTopics();
}
function home(posts) {
  const [p, ...rest] = posts;
  if (!p) {
    main.innerHTML = empty("No published articles yet.");
    return;
  }
  const topics = [...new Set(posts.map((p) => p.topic))];
  if (route === "/topics") {
    topicsPage(posts);
    return;
  }
  let selected = topics.includes(params.get("topic"))
    ? params.get("topic")
    : "";
  main.innerHTML = `<a class="hero" href="${url(p)}">${cover(p)}<div class="copy"><div class="eyebrow">${icon(Feather, 17)} Featured article</div><h1>${esc(p.title)}</h1><p>${esc(p.excerpt)}</p><span class="btn accent">Read article ${icon(ArrowRight)}</span></div></a>
 <div class="toolbar row"><h2>Latest articles</h2><div class="filters"></div><div class="switch row"><button aria-label="Grid view">${icon(LayoutGrid)}</button><button aria-label="List view">${icon(List, 20)}</button></div></div><section id="cards"></section><button id="more" class="btn">Load more</button>`;
  const cards = $("#cards"),
    buttons = document.querySelectorAll(".switch button");
  function layout(list) {
    cards.classList.toggle("list", list);
    buttons.forEach((b, i) =>
      b.setAttribute("aria-pressed", i === Number(list)),
    );
  }
  buttons.forEach((b, i) => (b.onclick = () => layout(!!i)));
  layout(activeTheme.layout === "list");
  let count = 9;
  function draw() {
    $(".hero").hidden = !!selected || !activeTheme.featured;
    $(".filters").innerHTML = ["", ...topics]
      .map(
        (t) =>
          `<button aria-pressed="${selected === t}">${esc(t || "All")}</button>`,
      )
      .join("");
    document.querySelectorAll(".filters button").forEach(
      (b, i) =>
        (b.onclick = () => {
          selected = topics[i - 1] || "";
          count = 9;
          if (!themePreview)
            history.replaceState(
              null,
              "",
              selected ? "/?topic=" + encodeURIComponent(selected) : "/",
            );
          draw();
        }),
    );
    const items = selected
      ? posts.filter((item) => item.topic === selected)
      : activeTheme.featured
        ? rest
        : posts;
    cards.innerHTML = items
      .slice(0, count)
      .map(
        (item) =>
          `<a class="card" href="${url(item)}"><div class="picture">${cover(item)}${tag(item)}</div><div>${meta(item)}<h3>${esc(item.title)} ${icon(ArrowUpRight, 22)}</h3><p>${esc(item.excerpt)}</p></div></a>`,
      )
      .join("");
    $("#more").hidden = count >= items.length;
    $(".toolbar").hidden = items.length === 0 && topics.length < 2;
  }
  $("#more").onclick = () => {
    count += 9;
    draw();
  };
  refreshHome = () => {
    layout(activeTheme.layout === "list");
    draw();
  };
  draw();
}
const socialIcons = {
  x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  facebook:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-8.2h2.7l.4-3.2h-3.1V7.5c0-.9.3-1.6 1.6-1.6h1.7V3.1c-.3 0-1.3-.1-2.5-.1-2.5 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.7V21z"/></svg>',
  line: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C6.5 3 2 6.6 2 11c0 3.9 3.5 7.2 8.2 7.9.3.1.8.2.9.5.1.3.1.7 0 1l-.1.8c0 .2-.2 1 .9.5 1.1-.4 5.8-3.4 7.9-5.9C21.3 14.2 22 12.7 22 11c0-4.4-4.5-8-10-8zm-3.6 10.6H6.1c-.3 0-.6-.3-.6-.6V8.8c0-.3.3-.6.6-.6s.6.3.6.6v3.6h1.7c.3 0 .6.3.6.6s-.3.6-.6.6zm1.8-.6c0 .3-.3.6-.6.6s-.6-.3-.6-.6V8.8c0-.3.3-.6.6-.6s.6.3.6.6V13zm4.8 0c0 .3-.2.5-.4.6h-.2c-.2 0-.4-.1-.5-.2l-2.1-2.8V13c0 .3-.3.6-.6.6s-.6-.3-.6-.6V8.8c0-.3.2-.5.4-.6h.2c.2 0 .4.1.5.2l2.1 2.8V8.8c0-.3.3-.6.6-.6s.6.3.6.6V13zm3.4-2.5c.3 0 .6.3.6.6s-.3.6-.6.6h-1.7v.7h1.7c.3 0 .6.3.6.6s-.3.6-.6.6h-2.3c-.3 0-.6-.3-.6-.6V8.8c0-.3.3-.6.6-.6h2.3c.3 0 .6.3.6.6s-.3.6-.6.6h-1.7v.7h1.7z"/></svg>',
  linkedin:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.9 8.5v11.1H3.2V8.5h3.7zM5 3.3c1.2 0 2 .8 2 1.9S6.2 7.1 5 7.1 3 6.3 3 5.2s.8-1.9 2-1.9zm15.8 9.9v6.4h-3.7v-6c0-1.5-.5-2.5-1.9-2.5-1 0-1.6.7-1.9 1.4-.1.2-.1.6-.1.9v6.2H9.5s.1-10.1 0-11.1h3.7v1.6c.5-.8 1.4-1.8 3.3-1.8 2.4 0 4.3 1.6 4.3 4.9z"/></svg>',
};
async function reader(slug) {
  const p = await api("posts/" + slug);
  title(p.title);
  const shareUrl = location.origin + "/post/" + slug;
  const encUrl = encodeURIComponent(shareUrl);
  const encTitle = encodeURIComponent(p.title);
  const canNativeShare = typeof navigator.share === "function";
  let liked = Boolean(p.liked);
  let likeCount = Number(p.likes ?? 0);
  main.innerHTML = `<div class="reading-progress" aria-hidden="true"><span></span></div><div class="narrow"><a class="back" href="/">${icon(ArrowLeft)} All articles</a><h1>${esc(p.title)}</h1><div class="row byline">${tag(p)} ${esc(p.author)} ${meta(p)}</div>${cover(p)}<nav id="toc" class="toc surface" aria-label="Table of contents" hidden></nav><article></article>
  <section class="article-actions" aria-label="Like and share">
    <button id="like-btn" class="btn like-btn" type="button" aria-pressed="${liked}">${icon(Heart, 18)}<span class="like-label">${liked ? "Liked" : "Like"}</span><span class="like-count">${likeCount}</span></button>
    <div class="share-group">
      <span class="share-label">Share</span>
      <button id="copy-link" class="btn share-btn" type="button" aria-label="Copy article link" title="Copy link">${icon(Link2, 16)}<span>Copy link</span></button>
      <a class="btn share-btn share-icon" href="https://twitter.com/intent/tweet?text=${encTitle}&url=${encUrl}" target="_blank" rel="noopener noreferrer" aria-label="Share on X" title="Share on X">${socialIcons.x}</a>
      <a class="btn share-btn share-icon" href="https://www.facebook.com/sharer/sharer.php?u=${encUrl}" target="_blank" rel="noopener noreferrer" aria-label="Share on Facebook" title="Share on Facebook">${socialIcons.facebook}</a>
      <a class="btn share-btn share-icon" href="https://social-plugins.line.me/lineit/share?url=${encUrl}" target="_blank" rel="noopener noreferrer" aria-label="Share on LINE" title="Share on LINE">${socialIcons.line}</a>
      <a class="btn share-btn share-icon" href="https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}" target="_blank" rel="noopener noreferrer" aria-label="Share on LinkedIn" title="Share on LinkedIn">${socialIcons.linkedin}</a>
      ${canNativeShare ? `<button id="native-share" class="btn share-btn share-icon" type="button" aria-label="More share options" title="More share options">${icon(Share2, 16)}</button>` : ""}
    </div>
  </section>
  ${
    p.prev || p.next
      ? `<nav class="post-pager" aria-label="Adjacent articles">${p.prev ? `<a class="pager-link surface" href="${url(p.prev)}"><small>${icon(ArrowLeft, 14)} Previous</small><strong>${esc(p.prev.title)}</strong></a>` : "<span></span>"}${p.next ? `<a class="pager-link surface next" href="${url(p.next)}"><small>Next ${icon(ArrowRight, 14)}</small><strong>${esc(p.next.title)}</strong></a>` : ""}</nav>`
      : ""
  }
  ${
    p.related?.length
      ? `<section class="related-posts"><h2>Keep reading</h2><div class="related-grid">${p.related.map((item) => `<a class="related-card surface" href="${url(item)}"><img src="${esc(item.cover || "/art/form.svg")}" alt="" loading="lazy"><div><small>${esc(item.topic)} · ${date(item.date)}</small><strong>${esc(item.title)}</strong></div></a>`).join("")}</div></section>`
      : ""
  }
  <section id="discussion"></section></div>`;
  const progressBar = $(".reading-progress span");
  const updateProgress = () => {
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - doc.clientHeight);
    progressBar.style.width = `${Math.min(100, Math.max(0, (window.scrollY / max) * 100))}%`;
  };
  window.addEventListener("scroll", updateProgress, { passive: true });
  updateProgress();
  const likeButton = $("#like-btn");
  let liking = false;
  function renderLike(animate = false) {
    likeButton.setAttribute("aria-pressed", String(liked));
    likeButton.querySelector(".like-label").textContent = liked
      ? "Liked"
      : "Like";
    likeButton.querySelector(".like-count").textContent = String(likeCount);
    if (animate) {
      likeButton.classList.remove("pop");
      void likeButton.offsetWidth;
      likeButton.classList.add("pop");
    }
  }
  likeButton.onclick = async () => {
    if (themePreview || liking) return;
    liking = true;
    const prevLiked = liked;
    const prevCount = likeCount;
    liked = !prevLiked;
    likeCount = Math.max(0, prevCount + (liked ? 1 : -1));
    renderLike(liked);
    try {
      const result = await api("posts/" + slug + "/like", "POST", {});
      liked = Boolean(result.liked);
      likeCount = Number(result.count ?? 0);
      renderLike(false);
    } catch (error) {
      liked = prevLiked;
      likeCount = prevCount;
      renderLike(false);
      notice(error.message);
    } finally {
      liking = false;
    }
  };
  const copyButton = $("#copy-link");
  copyButton.onclick = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      copyButton.innerHTML = `${icon(Check, 16)}<span>Copied</span>`;
      notice("Article link copied");
      setTimeout(() => {
        copyButton.innerHTML = `${icon(Link2, 16)}<span>Copy link</span>`;
      }, 2000);
    } catch {
      notice(shareUrl);
    }
  };
  const nativeShare = $("#native-share");
  if (nativeShare) {
    nativeShare.onclick = async () => {
      try {
        await navigator.share({
          title: p.title,
          text: p.excerpt || p.title,
          url: shareUrl,
        });
      } catch (error) {
        if (error?.name !== "AbortError") notice(error.message);
      }
    };
  }
  const { render } = await import("./reader.js");
  const article = $("article");
  const toc = $("#toc");
  function buildToc() {
    const headings = [...article.querySelectorAll("h2, h3")].filter((h) =>
      h.textContent.trim(),
    );
    if (headings.length < 2) {
      toc.hidden = true;
      return;
    }
    const items = headings.map((h, i) => {
      if (!h.id) h.id = "section-" + (i + 1);
      return `<li class="toc-${h.tagName.toLowerCase()}"><a href="#${esc(h.id)}">${esc(h.textContent.trim())}</a></li>`;
    });
    toc.innerHTML = `<details open><summary>On this page</summary><ol>${items.join("")}</ol></details>`;
    toc.hidden = false;
  }
  let articleMode;
  refreshArticle = () => {
    const mode = actualMode();
    if (mode !== articleMode) {
      articleMode = mode;
      render(p.body, article, mode);
      buildToc();
    }
  };
  refreshArticle();
  if (!state.comments) return;
  const discussion = $("#discussion");
  const signIn = "/account?next=" + encodeURIComponent("/post/" + slug);
  const commentCount = p.comments.length;
  discussion.innerHTML = `<div class="discussion-title"><h2>Discussion</h2><span class="pill">${commentCount} ${commentCount === 1 ? "comment" : "comments"}</span></div>
  ${commentCount ? '<div class="comment-list">' + p.comments.map((c) => `<div class="public-comment">${avatar(c, esc)}<div class="comment-body"><div class="comment-meta"><strong>${esc(c.name)}</strong><time datetime="${esc(c.created)}">${timestamp(c.created)}</time></div><p>${esc(c.body)}</p></div></div>`).join("") + "</div>" : '<p class="empty-discussion">No comments yet — be the first to share your thoughts.</p>'}
  <div class="surface comment-compose">${
    state.requireLogin && !state.member
      ? `<div class="comment-signin-prompt"><div><h3>Join the discussion</h3><p>Sign in with your reader account to leave a comment.</p></div><a class="btn dark" href="${signIn}">Sign in</a></div>`
      : `<form>
      <div class="comment-compose-head">
        <h3>Leave a comment</h3>
        ${
          state.member
            ? `<div class="comment-identity">${avatar(state.member, esc)}<span>Commenting as <strong>${esc(state.member.name)}</strong></span></div>`
            : `<a class="text-link" href="${signIn}">Sign in as a member →</a>`
        }
      </div>
      ${state.member ? "" : `<label>Name<input required name="name" autocomplete="nickname" maxlength="80" placeholder="Your display name"></label>`}
      <label>Comment<textarea required name="body" maxlength="3000" rows="4" placeholder="Share your thoughts, feedback, or questions…"></textarea></label>
      <div class="comment-compose-foot">
        <span class="comment-counter">0 / 3,000</span>
        <button type="submit" class="btn dark">Post comment</button>
      </div>
      <p class="form-message" role="status"></p></form>`
  }</div>`;
  const form = discussion.querySelector("form");
  if (form) {
    const counter = form.querySelector(".comment-counter");
    const bodyInput = form.elements.body;
    bodyInput.addEventListener("input", () => {
      counter.textContent = `${bodyInput.value.length.toLocaleString()} / 3,000`;
    });
    submit(
      form,
      async (data) => {
        const result = await api(
          "posts/" + slug + "/comments",
          "POST",
          Object.fromEntries(data),
        );
        if (result.status === "approved") {
          location.hash = "discussion";
          location.reload();
        } else {
          bodyInput.value = "";
          counter.textContent = "0 / 3,000";
          form.querySelector("[role=status]").textContent =
            "Thanks! Your comment has been submitted and is awaiting moderation.";
        }
      },
      "Posting…",
    );
  }
}
async function admin() {
  title("Admin");
  if (!state.staff) {
    workspaceSignIn(main, { api, esc });
    return;
  }
  const requestedTab = params.get("tab");
  const tab =
    state.admin || ["history", "password"].includes(requestedTab)
      ? requestedTab || "posts"
      : "posts";
  const edit = params.get("edit");
  const editPage = params.get("editPage");
  if (state.admin && editPage !== null) {
    const pages = await api("admin/pages");
    main.innerHTML = '<section id="panel"></section>';
    return editor(
      $("#panel"),
      editPage
        ? pages.find((p) => p.slug === editPage)
        : { status: "draft", showInNav: true, navOrder: 10 },
      "page",
    );
  }
  const posts = await api("admin/posts");
  if (edit !== null && !params.has("revision")) {
    main.innerHTML = '<section id="panel"></section>';
    return editor(
      $("#panel"),
      edit
        ? posts.find((p) => p.slug === edit)
        : {
            date: dateInZone(site.timezone),
            author: state.admin ? site.author : state.staff.name,
          },
    );
  }
  const comments = state.admin ? await api("admin/comments") : [];
  main.innerHTML = dashboard(tab, posts, comments, {
    icon,
    admin: state.admin,
  });
  $("#logout").onclick = async () => {
    await api("logout", "POST", {});
    location.reload();
  };
  let panel = $("#panel");
  panel.className = "admin-panel";
  if (tab === "writers") return adminWriters(panel, { api, esc });
  if (tab === "media") return adminMedia(panel, { api, esc, notice });
  if (tab === "password") return staffPassword(panel, api);
  if (tab === "members") return adminMembers(panel, { api, esc });
  if (tab === "theme") {
    const [{ themeAdmin }, pages] = await Promise.all([
      import("./theme-admin.js"),
      api("admin/pages"),
    ]);
    return themeAdmin(panel, { api, theme: activeTheme, posts, pages });
  }
  if (tab === "settings") return adminSettings(panel, { api, esc });
  if (tab === "pages") {
    const pages = await api("admin/pages");
    panel.classList.add("surface", "collection");
    panel.innerHTML = `<div class="collection-controls"><input type="search" aria-label="Search pages" placeholder="Search pages"><select aria-label="Page status"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select></div><div class="post-list"></div>`;
    const [search, filter] = panel.querySelectorAll("input,select");
    const list = panel.querySelector(".post-list");
    function draw() {
      const query = search.value.trim().toLowerCase();
      list.innerHTML =
        pages
          .filter(
            (p) =>
              (!filter.value || p.status === filter.value) &&
              `${p.title} ${p.slug} ${p.description}`
                .toLowerCase()
                .includes(query),
          )
          .map(
            (p) =>
              `<a class="post-row" href="?tab=pages&editPage=${p.slug}"><img src="${esc(p.cover || "/art/form.svg")}" alt="" loading="lazy"><span><strong>${esc(p.title)}</strong><small>/${esc(p.slug)}${p.showInNav ? ` · Menu (#${p.navOrder})` : ""}${p.showInFooter ? " · Footer" : ""}${p.updated ? ` · Updated ${date(p.updated)}` : ""}</small></span><span class="pill ${p.status === "published" ? "positive" : ""}">${p.status}</span>${icon(ArrowUpRight, 16)}</a>`,
          )
          .join("") ||
        empty(
          pages.length
            ? "No matching pages."
            : "No custom pages yet. Create an About, Contact, or Privacy page using + New page.",
        );
    }
    search.oninput = filter.onchange = draw;
    draw();
    return;
  }
  if (tab === "history") {
    const revisions = await api("admin/history");
    panel.classList.add("surface", "collection");
    panel.innerHTML =
      "<p>Choose an earlier version to review. Changes take effect only when you save.</p>" +
      (revisions
        .map(
          (r) =>
            `<a class="entry" href="?revision=${r.id}">${esc(r.slug)} · ${timestamp(r.time)} ${icon(ArrowUpRight)}</a>`,
        )
        .join("") || empty("No saved versions yet"));
  } else if (params.has("revision")) {
    const old = await api(
      "admin/history/" + encodeURIComponent(params.get("revision")),
    );
    const current = posts.find((p) => p.slug === old.slug);
    main.innerHTML = '<section id="panel"></section>';
    panel = $("#panel");
    await editor(panel, {
      ...old,
      version: current?.version,
      status: current?.status || "draft",
      writerId: current?.writerId ?? old.writerId,
    });
    panel.insertAdjacentHTML(
      "afterbegin",
      "<p>Review this earlier version before saving. Saving replaces the current post.</p>",
    );
  } else if (tab === "comments") {
    panel.classList.add("surface", "collection");
    panel.innerHTML = `<div class="collection-controls"><select aria-label="Comment status"><option value="">All comments</option><option value="pending">Pending</option><option value="approved">Approved</option></select></div><div class="moderation-list"></div>`;
    const filter = panel.querySelector("select");
    const list = panel.querySelector(".moderation-list");
    function draw() {
      list.innerHTML =
        comments
          .filter((c) => !filter.value || c.status === filter.value)
          .map(
            (c) =>
              `<div class="comment"><div class="comment-identity">${avatar(c, esc)}<div><strong>${esc(c.name)}</strong><small>${esc(c.post)} · ${timestamp(c.created)}</small></div><span class="pill ${c.status === "approved" ? "positive" : ""}">${esc(c.status)}</span></div><p>${esc(c.body)}</p><div class="row"><button class="btn" data-id="${c.id}" value="${c.status === "pending" ? "approved" : "pending"}">${c.status === "pending" ? "Approve" : "Hide"}</button><button class="btn" data-id="${c.id}" value="delete">Delete</button></div></div>`,
          )
          .join("") || empty("No comments found.");
    }
    filter.onchange = draw;
    draw();
    list.onclick = async (event) => {
      const button = event.target.closest("[data-id]");
      if (!button || (button.value === "delete" && !confirm("Delete comment?")))
        return;
      button.disabled = true;
      try {
        await api("admin/comments/" + button.dataset.id, "PATCH", {
          status: button.value,
        });
        const index = comments.findIndex(
          (c) => String(c.id) === button.dataset.id,
        );
        if (button.value === "delete") comments.splice(index, 1);
        else comments[index].status = button.value;
        const badge = main.querySelector(
          '.dashboard-sidebar a[href$="tab=comments"] small',
        );
        const count = comments.filter((c) => c.status === "pending").length;
        if (badge) {
          badge.hidden = !count;
          badge.textContent = count;
        } else if (count)
          main
            .querySelector('.dashboard-sidebar a[href$="tab=comments"]')
            .insertAdjacentHTML("beforeend", `<small>${count}</small>`);
        draw();
      } finally {
        button.disabled = false;
      }
    };
  } else {
    panel.classList.add("surface", "collection");
    panel.innerHTML = `<div class="collection-controls"><input type="search" aria-label="Search posts" placeholder="Search posts"><select aria-label="Post status"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select></div><div class="post-list"></div>`;
    const [search, filter] = panel.querySelectorAll("input,select");
    const list = panel.querySelector(".post-list");
    function draw() {
      const query = search.value.trim().toLowerCase();
      list.innerHTML =
        posts
          .filter(
            (p) =>
              (!filter.value || p.status === filter.value) &&
              `${p.title} ${p.topic} ${p.slug}`.toLowerCase().includes(query),
          )
          .map(
            (p) =>
              `<a class="post-row" href="?edit=${p.slug}"><img src="${esc(p.cover || "/art/form.svg")}" alt="" loading="lazy"><span><strong>${esc(p.title)}</strong><small>${esc(p.topic)} · ${date(p.date)}${p.likes ? ` · ♥ ${p.likes}` : ""}</small></span><span class="pill ${p.status === "published" ? "positive" : ""}">${p.status}</span>${icon(ArrowUpRight, 16)}</a>`,
          )
          .join("") || empty("No matching posts.");
    }
    search.oninput = filter.onchange = draw;
    draw();
  }
}
async function editor(panel, post, kind = "post") {
  if (!post) throw Error(kind === "page" ? "Page not found" : "Post not found");
  const { mountEditor } = await import("./editor.js");
  const writers = state.admin && kind === "post" ? await api("admin/writers") : [];
  mountEditor(panel, post, {
    api,
    esc,
    icon,
    notice,
    site,
    staff: state.staff,
    readerMode: resolvedMode(activeTheme.mode, deviceTheme.matches),
    writers,
    kind,
  });
}
async function customPage(slug) {
  const page = await api("pages/" + slug);
  title(page.title);
  main.innerHTML = `<div class="narrow"><h1>${esc(page.title)}</h1>${page.cover ? cover(page) : ""}<article></article></div>`;
  const { render } = await import("./reader.js");
  const article = $("article");
  let pageMode;
  refreshArticle = () => {
    const mode = actualMode();
    if (mode !== pageMode) {
      pageMode = mode;
      render(page.body, article, mode);
    }
  };
  refreshArticle();
}
try {
  if (route === "/admin") await admin();
  else if (route === "/account") {
    title("Account");
    account(main, state, { api, esc });
  } else if (route.startsWith("/post/")) await reader(route.slice(6));
  else if (route === "/about") {
    if (state.hasAboutPage) {
      await customPage("about");
    } else {
      title("About");
      main.innerHTML = `<div class="narrow"><h1>About ${esc(site.name)}</h1><p>${esc(site.about)}</p></div>`;
    }
  } else if (route === "/" || route === "/topics") {
    title("Home");
    home(await api("posts"));
  } else if (/^\/[a-z0-9][a-z0-9-]{0,99}$/.test(route)) {
    await customPage(route.slice(1));
  } else {
    throw Error("Page not found");
  }
} catch (e) {
  main.innerHTML = empty(e.message) + '<a href="/">Back home</a>';
  console.error(e);
}
