# MDE Blogs

A lightweight, file-based Markdown blog and publishing platform built with [@winai/mde](https://github.com/winai543/mde) and **MDE UI** for reading and live preview, inspired by [MDE Wiki](https://github.com/winai543/mde-wiki). Ships with full Markdown & MDE component authoring, custom Pages management, Themes & Google Fonts, Likes, Social Sharing, complete SSR SEO, persistent sessions, and SQLite / PostgreSQL / MySQL support.

<p>
  <img src="docs/desktop.png" alt="MDE Blogs desktop preview" width="68%" />
  <img src="docs/mobile.png" alt="MDE Blogs mobile preview" width="29%" />
</p>

## Key Features

- **Full Markdown & MDE UI**: Write articles and pages in Markdown enhanced with interactive MDE components (`Tabs`, `Card`, `Notice`, `Timeline`, `Hero`, `Chart`, `Mermaid`, `KaTeX Math`) and real-time split preview.
- **Reader Experience**: Auto-generated **Table of Contents**, top **reading progress bar**, **Previous / Next** and **Related articles**, plus a **Liked articles** list in `/account`.
- **File-Based Posts, Pages & Media Library**: Store posts (`content/posts/`) and standalone pages (`content/pages/`) as plain UTF-8 `.md` files with YAML front matter. Manage `About`, `Contact`, `Privacy`, and uploaded images (**Admin → Media**) directly from Workspace.
- **Topics Explorer & Global Search**: Browse subjects via rich Topic cards with search and sorting, and press `/` anywhere to search both articles and pages.
- **Theme & Google Fonts Manager**: 6 curated presets (`Journal`, `Forest`, `Studio`, `Ink`, `Ocean`, `Slate`), Light / Dark / System modes, custom Hex palettes with live **WCAG AA/AAA contrast validation**, **Google Fonts** picker (curated pairings, international & editorial fonts, or any custom Google Font name), text sizing, and Desktop/Mobile Live Preview.
- **Likes & Social Share**: Persistent likes for both signed-in members and anonymous visitors (deduplicated per account/visitor cookie), plus one-click sharing to **X**, **Facebook**, **LINE**, **LinkedIn**, **Copy link**, and the native **Web Share API**.
- **Complete SSR SEO**: Server-rendered `<head>` metadata (`canonical`, Open Graph, Twitter Cards, `theme-color`), **JSON-LD** structured data (`BlogPosting`, `BreadcrumbList`, `WebPage`, `CollectionPage`), `/robots.txt`, `/sitemap.xml`, and `/rss.xml`.
- **Persistent Login & Role-Based Access**: Database-backed SHA-256 sessions that survive server restarts, 30-day **Keep me signed in** with sliding refresh, password visibility toggles, and separate **Admin**, **Writers**, and **Members** roles.
- **Flexible Database Support**: Works out of the box with zero-config SQLite (`node:sqlite`), or switch to PostgreSQL or MySQL via `config.json` or environment variables.

---

## Quick Start

Requires **Node.js 22.14+** (Node.js 24 LTS recommended).

```sh
git clone https://github.com/winai543/mde-blogs.git
cd mde-blogs
npm ci
npm run build
npm start
```

Open in your browser:
- Public site: [http://127.0.0.1:3000](http://127.0.0.1:3000)
- Workspace (Admin): [http://127.0.0.1:3000/admin](http://127.0.0.1:3000/admin)

You can customize the bind address with `HOST` and `PORT` (e.g. `HOST=0.0.0.0 PORT=8080 npm start`). During development, `npm run dev` builds the frontend once and starts the server with `node --watch`.

### Default Admin Account & Persistent Sessions

- The initial administrator username is `admin`. On first startup, the password is initialized from `ADMIN_PASSWORD` or generated automatically into `data/admin-password`.
- Once signed in, you can change your password under **Admin → My password**.
- Sessions are stored as SHA-256 hashes in the database, so **logins persist across server restarts**. Checking **Keep me signed in** keeps the session active for **30 days** with automatic sliding renewal; unchecking it creates a browser session cookie (up to 12 hours).

---

## Building Projects with `@winai/mde`

MDE Blogs serves as a clean reference implementation for building real-world web applications with **[@winai/mde](https://github.com/winai543/mde)** — from a fast reader view to a full split-screen Markdown authoring studio.

### 1. Install `@winai/mde`

```sh
npm install @winai/mde
```

### 2. Create a Lightweight Markdown + MDE UI Renderer

In this project, rendering is isolated into a 5-line module ([`reader.js`](reader.js)) and loaded dynamically (`import("./reader.js")`) only on routes that render Markdown, keeping the home page fast:

```js
import { createEngine } from "@winai/mde";
import { mdeUI } from "@winai/mde/ui";

const engine = createEngine().use(mdeUI);

export const render = (body, node, theme = "light") =>
  engine.render(body, node, { theme });
```

### 3. Sync with Light / Dark Themes Automatically

Whenever the reader toggles appearance mode (or the OS color scheme changes), simply re-invoke `render(body, container, mode)` with `"light"` or `"dark"`. All MDE UI blocks — code blocks, Mermaid diagrams, tabs, and callouts — immediately adapt to the active theme. See [`main.js`](main.js) for the full pattern.

### 4. Pair with CodeMirror 6 for Live Split Preview

[`editor.js`](editor.js) combines **CodeMirror 6** with debounced `import("./reader.js")` rendering to power **Write / Split / Preview** modes and a one-click **MDE** component inserter. For example:

```markdown
:::: tabs {label="Editing options"}
::: tab {title="Local editor"}
Edit `.md` files directly in `content/posts/` and refresh the page.
:::
::: tab {title="Admin"}
Open **Admin → Posts** and use Split mode to preview live before publishing.
:::
::::
```

Built-in MDE blocks available in the editor's **MDE** menu: `Notice`, `Card`, `Tabs`, `Disclosure`, `Two columns`, `Timeline`, `Hero`, `Attributed quote`, `Badge`, `Tag`, `Keyboard key`, `Spoiler`, `Metric`, `Progress`, `Chart`, `Flowchart`, `Mermaid`, and `Math` (KaTeX).

### 5. Project Architecture

```text
├── content/
│   ├── posts/          # Published & draft Markdown posts (*.md)
│   ├── pages/          # Custom Markdown pages (*.md, including about.md)
│   ├── media/          # Uploaded images (JPEG, PNG, WebP)
│   ├── history/        # Automatic post revision archives
│   └── page-history/   # Automatic page revision archives
├── lib/
│   ├── database.js     # SQLite / PostgreSQL / MySQL adapter
│   ├── posts.js        # Post file storage & YAML front matter validation
│   ├── pages.js        # Page file storage & reserved slug protection
│   ├── seo.js          # SSR meta tags, JSON-LD, robots.txt, sitemap.xml, rss.xml
│   ├── site-settings.js# Site preferences & theme persistence (data/site-settings.json)
│   ├── staff.js        # Admin & writer authentication and management
│   └── members.js      # Member registration, profiles, and avatars
├── server.js           # Express server, REST API, and SSR HTML injection
├── main.js             # Client router, Topics, Reader, Like/Share, Admin shell
├── reader.js           # @winai/mde + mdeUI renderer
├── editor.js           # CodeMirror 6 + MDE editor (shared by Posts and Pages)
├── themes.js           # Theme presets, Google Fonts, WCAG contrast, CSS generator
└── theme-admin.js      # Visual Theme & Google Fonts studio with Live Preview
```

> **Reusing in your own project**: Drop [`reader.js`](reader.js) into any frontend stack (Vite, Express, Astro, React, Vue, etc.) and reference the Content-Security-Policy header in [`server.js`](server.js) for a secure, production-ready setup.

---

## MDE Editor

<p>
  <img src="docs/editor.png" alt="MDE Blogs Editor in Split Preview mode" width="100%" />
</p>

Built with **CodeMirror 6** and **[@winai/mde](https://github.com/winai543/mde)**, the same editor powers both **Posts** and **Pages**:

- **Three Authoring Modes (`Write` / `Split` / `Preview`) + Focus Mode**: Write distraction-free, preview live side by side, or inspect the full rendered output. Expand into **Focus mode** (`Esc` to exit), with a live status bar showing character count, reading time, and cursor line/column.
- **One-Click `MDE ▾` Component Picker**: Insert rich blocks (`Tabs`, `Card`, `Notice`, `Disclosure`, `Two columns`, `Timeline`, `Hero`, `Metric`, `Progress`, `Chart`, `Flowchart`, `Mermaid`, `Math`) without memorizing syntax.
- **Complete Formatting Toolbar & Shortcuts**: Undo/Redo, Heading levels (`H1`–`H6`), Bold (`Ctrl/Cmd+B`), Italic (`Ctrl/Cmd+I`), Strikethrough, Highlight, Lists, Checklists, Quotes, Tables, Code blocks with copy buttons, Find & Replace (`Ctrl/Cmd+F`), and Save (`Ctrl/Cmd+S`).
- **Smart Slugs & Effortless Media**: Auto-generates clean URL slugs from titles (including automatic Thai RTGS romanization via `thai-rtgs`), and supports **paste from clipboard** and **drag-and-drop** image uploads (JPEG, PNG, WebP up to 6 MB).
- **Collapsible Settings Drawer & Instant View**: Configure URL slug, topic/menu placement, byline, publication date picker, cover image, SEO description, and `Draft` / `Published` status — plus a **`View ↗`** button to open published content immediately.
- **Built-In Safety Net**: Automatically backs up unsaved tab edits in `sessionStorage` and archives every previous file version on save or delete so you can inspect and restore earlier revisions from **Admin → History**.

---

## Managing Content (Posts & Pages)

### Posts

Create posts in **Admin → New post**, or edit UTF-8 Markdown files directly in `content/posts/<slug>.md` and refresh the browser:

```markdown
---
title: First Note
topic: Essays
author: Editorial Team
date: 2026-12-31
excerpt: The beginning of an independent journal.
cover: /art/forest.svg
status: published
---

## Hello

Write **Markdown** or insert interactive MDE components here.
```

- Slugs must use lowercase letters, numbers, and hyphens (up to 100 characters). Once saved, the slug is locked to preserve URLs, likes, and comments.
- Images uploaded from the editor are stored in `content/media/`.

### Custom Pages

Open **Admin → Pages** to create and manage standalone pages such as `about`, `contact`, or `privacy-policy` using the full MDE Editor:

- A starter [`content/pages/about.md`](content/pages/about.md) is included and immediately editable from **Admin → Pages**.
- Toggle **Show in navigation menu** (with **Menu order**) and/or **Show in footer** to control where each page appears across the site.
- Published pages are served at `/<slug>`, indexed in global search (`/`), previewable in **Admin → Themes**, and included in `/sitemap.xml`.
- Reserved system paths (`admin`, `account`, `topics`, `post`, `api`, `media`, `rss`, `sitemap`, etc.) are automatically protected.

---

## Themes & Google Fonts

Open **Admin → Themes** to customize the entire site visually:

- **Presets**: Choose from 6 built-in themes (`Journal`, `Forest`, `Studio`, `Ink`, `Ocean`, `Slate`).
- **Light & Dark Palettes**: Edit background, surface, text, and accent colors independently using color pickers or direct Hex inputs, with a live **WCAG Contrast (AA / AAA)** badge (publishing is blocked if contrast drops below 4.5:1).
- **Google Fonts**: Pick one-click font pairings (`Editorial Thai`, `Modern Thai`, `Classic Journal`, `Clean Studio`), choose separate Heading and Body fonts from the curated Google Fonts catalog, or enter any **Custom Google Font** family name. Includes text sizing (`Compact` / `Standard` / `Large`) and a live font specimen preview.
- **Layout & Live Preview**: Configure reading width, corner radius, grid/list layout, featured hero toggle, and preview Home, Topics, Articles, Pages, and Account in both Desktop and Mobile viewports before publishing.

---

## SEO, RSS, Likes & Social Share

- **Server-Side SEO**: Every public route renders complete `<head>` metadata including `<html lang>`, `<title>`, `<meta name="description">`, `<meta name="theme-color">`, `<link rel="canonical">`, Open Graph (`og:*`, `article:*`), Twitter Cards, and **JSON-LD** structured data. Set your canonical domain in **Admin → Settings → Site URL**.
- **Crawler & Feed Endpoints**: `/robots.txt`, `/sitemap.xml`, and `/rss.xml` are generated dynamically from published posts and pages.
- **Likes & Social Share**: Readers can like/unlike articles with optimistic UI updates persisted to the database, and share via **X**, **Facebook**, **LINE**, **LinkedIn**, **Copy link**, or the native **Web Share API**.

---

## Roles & Site Settings

- **Writers**: Administrators can create writer accounts, toggle publishing permissions, reset passwords, or suspend accounts under **Admin → Writers**. Writers can only edit posts they own or are assigned to.
- **Members & Comments**: Visitors can register and manage their display name, avatar, bio, and password at `/account`. Admins moderate comments in **Admin → Comments** and manage members in **Admin → Members**.
- **Settings**: Configure site name, default author, site description (for SEO & RSS), Site URL, **Google Analytics 4 ID** (`G-XXXXXXXXXX`), date locale, time zone, registration toggle, and comment moderation policies in **Admin → Settings** (saved to `data/site-settings.json`, overriding matching keys in `config.json`). When a GA4 ID is configured, MDE Blogs automatically loads `gtag.js` on public pages (excluding `/admin` and `/theme-preview`) and updates Content-Security-Policy headers accordingly.

---

## Database

Posts, pages, and media always live on disk. The database stores `comments`, `members`, `staff`, `likes`, and `sessions`. SQLite (`data/blog.sqlite` via `node:sqlite`) is used by default.

Switch to PostgreSQL or MySQL in `config.json` or via environment variables:

```sh
DB_DRIVER=sqlite npm start
DB_DRIVER=postgres DATABASE_URL='postgresql://user:password@localhost:5432/blog' npm start
DB_DRIVER=mysql DATABASE_URL='mysql://user:password@localhost:3306/blog' npm start
```

> Copy `config.example.json` to `config.json` for custom configuration (`config.json` is gitignored). For MySQL, use `utf8mb4`.

---

## Testing

```sh
npm test
```

The test suite runs against a temporary SQLite database by default and covers posts, pages, comments, likes, themes & Google Fonts, SEO/Sitemap/RSS, persistent sessions across server restarts, writer permissions, and slug generation. Set `TEST_POSTGRES` and `TEST_MYSQL` to test against PostgreSQL and MySQL instances as well.

## Production Checklist

- Serve behind **HTTPS**, set `"secureCookies": true`, and set `"trustProxy": true` (or hop count) in `config.json` when running behind Nginx, Caddy, or Cloudflare.
- Configure **Site URL** in **Admin → Settings** (e.g. `https://blog.example.com`) so canonical links, Open Graph tags (with PNG fallback `/og-default.png`), `sitemap.xml`, and `rss.xml` use your production domain.
- Serve exclusively through the Node.js application — never expose `data/` or `content/` directly via a static web server.
- Back up `content/`, `data/`, and `config.json` regularly (stop the server before copying `data/` when using SQLite).

### Docker Deployment

```sh
docker compose up -d --build
```

Mounts `./content` and `./data` as persistent volumes and exposes port `3000`.

## License

Licensed under the [MIT License](LICENSE).
