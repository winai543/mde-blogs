import { themeColor } from "../themes.js";

const escapeHtml = (value) =>
  String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const escapeXml = (value) =>
  escapeHtml(value).replaceAll("'", "&apos;");

export function resolveBaseUrl(site, req) {
  if (site?.url) return site.url.replace(/\/+$/, "");
  const host = req.get("host") || "localhost";
  const proto = req.protocol || "http";
  return `${proto}://${host}`;
}

function absoluteUrl(baseUrl, path) {
  if (!path) return "";
  if (/^https?:\/\//i.test(path)) return path;
  return baseUrl + (path.startsWith("/") ? path : "/" + path);
}

function plainExcerpt(post, fallback) {
  if (post?.excerpt) return post.excerpt;
  if (post?.body) {
    const clean = post.body
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#>*_`[\]()!~|]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (clean) return clean.length > 160 ? clean.slice(0, 157) + "…" : clean;
  }
  return fallback || "";
}

function jsonLd(data) {
  return `<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>`;
}

export function seoHead({
  site,
  theme,
  mode,
  route,
  post,
  page,
  topics = [],
  baseUrl,
  noindex = false,
}) {
  let pageTitle = site.name;
  let description = site.about || site.name;
  let ogType = "website";
  let canonicalPath = route === "/theme-preview" ? "/" : route;

  if (post) {
    pageTitle = `${post.title} · ${site.name}`;
    description = plainExcerpt(post, site.about);
    ogType = "article";
    canonicalPath = `/post/${post.slug}`;
  } else if (page) {
    pageTitle = `${page.title} · ${site.name}`;
    description = page.description || plainExcerpt(page, site.about);
    canonicalPath = `/${page.slug}`;
  } else if (route === "/topics") {
    pageTitle = `Topics · ${site.name}`;
    description = topics.length
      ? `Browse articles by topic on ${site.name}: ${topics.slice(0, 6).join(", ")}.`
      : `Browse all topics on ${site.name}.`;
  } else if (route === "/about") {
    pageTitle = `About · ${site.name}`;
    description = site.about || `About ${site.name}.`;
  } else if (route === "/account") {
    pageTitle = `Account · ${site.name}`;
  } else if (route === "/admin") {
    pageTitle = `Admin · ${site.name}`;
  }

  const canonical = absoluteUrl(baseUrl, canonicalPath);
  const rawCover = post?.cover || page?.cover || "";
  const socialCover =
    rawCover && !/\.svg($|\?)/i.test(rawCover) ? rawCover : "/og-default.png";
  const image = absoluteUrl(baseUrl, socialCover);
  const ogLocale = (site.locale || "en-US").replace("-", "_");
  const twitterCard = "summary_large_image";
  const color = themeColor(theme, mode);

  const tags = [
    `<title>${escapeHtml(pageTitle)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}">`,
    `<meta name="theme-color" content="${escapeHtml(color)}">`,
    noindex ? `<meta name="robots" content="noindex, nofollow">` : "",
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(site.name)} RSS" href="${escapeHtml(absoluteUrl(baseUrl, "/rss.xml"))}">`,
    `<meta property="og:site_name" content="${escapeHtml(site.name)}">`,
    `<meta property="og:locale" content="${escapeHtml(ogLocale)}">`,
    `<meta property="og:type" content="${ogType}">`,
    `<meta property="og:title" content="${escapeHtml(pageTitle)}">`,
    `<meta property="og:description" content="${escapeHtml(description)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta property="og:image" content="${escapeHtml(image)}">`,
    `<meta name="twitter:card" content="${twitterCard}">`,
    `<meta name="twitter:title" content="${escapeHtml(pageTitle)}">`,
    `<meta name="twitter:description" content="${escapeHtml(description)}">`,
    `<meta name="twitter:image" content="${escapeHtml(image)}">`,
  ];

  if (post) {
    tags.push(
      `<meta property="article:published_time" content="${escapeHtml(post.date)}">`,
      `<meta property="article:author" content="${escapeHtml(post.author)}">`,
      `<meta property="article:section" content="${escapeHtml(post.topic)}">`,
    );
    const wordCount = post.body
      ? post.body.trim().split(/\s+/).filter(Boolean).length
      : undefined;
    tags.push(
      jsonLd({
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: post.title,
        description,
        image,
        datePublished: post.date,
        dateModified: post.date,
        articleSection: post.topic,
        wordCount,
        inLanguage: site.locale || "en-US",
        author: { "@type": "Person", name: post.author },
        publisher: {
          "@type": "Organization",
          name: site.name,
          logo: {
            "@type": "ImageObject",
            url: absoluteUrl(baseUrl, "/mark.svg"),
          },
        },
        mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      }),
      jsonLd({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: absoluteUrl(baseUrl, "/"),
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Topics",
            item: absoluteUrl(baseUrl, "/topics"),
          },
          {
            "@type": "ListItem",
            position: 3,
            name: post.topic,
            item: absoluteUrl(
              baseUrl,
              "/?topic=" + encodeURIComponent(post.topic),
            ),
          },
          {
            "@type": "ListItem",
            position: 4,
            name: post.title,
            item: canonical,
          },
        ],
      }),
    );
  } else if (!noindex) {
    const schemaType = page
      ? "WebPage"
      : route === "/topics"
        ? "CollectionPage"
        : route === "/about"
          ? "AboutPage"
          : "Blog";
    tags.push(
      jsonLd({
        "@context": "https://schema.org",
        "@type": schemaType,
        name: pageTitle,
        description,
        url: canonical,
        inLanguage: site.locale || "en-US",
      }),
    );
  }

  return tags.filter(Boolean).join("");
}

export function robotsTxt(baseUrl) {
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /account",
    "Disallow: /theme-preview",
    "Disallow: /api/",
    "",
    `Sitemap: ${absoluteUrl(baseUrl, "/sitemap.xml")}`,
    "",
  ].join("\n");
}

export function sitemapXml(baseUrl, posts, pages = []) {
  const latest = posts[0]?.date;
  const hasCustomAbout = pages.some((p) => p.slug === "about");
  const staticUrls = [
    { loc: "/", lastmod: latest, priority: "1.0" },
    { loc: "/topics", lastmod: latest, priority: "0.8" },
    ...(!hasCustomAbout ? [{ loc: "/about", priority: "0.6" }] : []),
  ];
  const entries = [
    ...staticUrls.map(
      ({ loc, lastmod, priority }) =>
        `<url><loc>${escapeXml(absoluteUrl(baseUrl, loc))}</loc>${lastmod ? `<lastmod>${escapeXml(lastmod)}</lastmod>` : ""}<priority>${priority}</priority></url>`,
    ),
    ...pages.map(
      (page) =>
        `<url><loc>${escapeXml(absoluteUrl(baseUrl, `/${page.slug}`))}</loc>${page.updated ? `<lastmod>${escapeXml(page.updated)}</lastmod>` : ""}<priority>0.7</priority></url>`,
    ),
    ...posts.map(
      (post) =>
        `<url><loc>${escapeXml(absoluteUrl(baseUrl, `/post/${post.slug}`))}</loc><lastmod>${escapeXml(post.date)}</lastmod><priority>0.9</priority></url>`,
    ),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
}

export function rssXml(site, baseUrl, posts) {
  const selfUrl = absoluteUrl(baseUrl, "/rss.xml");
  const homeUrl = absoluteUrl(baseUrl, "/");
  const lastBuildDate = posts[0]
    ? new Date(posts[0].date + "T00:00:00Z").toUTCString()
    : new Date().toUTCString();
  const items = posts
    .map((post) => {
      const link = absoluteUrl(baseUrl, `/post/${post.slug}`);
      const pubDate = new Date(post.date + "T00:00:00Z").toUTCString();
      const desc = plainExcerpt(post, "");
      return `  <item>
    <title>${escapeXml(post.title)}</title>
    <link>${escapeXml(link)}</link>
    <guid isPermaLink="true">${escapeXml(link)}</guid>
    <pubDate>${escapeXml(pubDate)}</pubDate>
    <category>${escapeXml(post.topic)}</category>
    <description>${escapeXml(desc)}</description>
  </item>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${escapeXml(site.name)}</title>
  <link>${escapeXml(homeUrl)}</link>
  <description>${escapeXml(site.about || site.name)}</description>
  <language>${escapeXml(site.locale || "en-US")}</language>
  <lastBuildDate>${escapeXml(lastBuildDate)}</lastBuildDate>
  <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml"/>
${items}
</channel>
</rss>
`;
}
