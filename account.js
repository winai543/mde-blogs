import {
  createElement,
  BookOpen,
  FileText,
  Files,
  Image,
  History,
  MessageSquare,
  Settings,
  Palette,
  Users,
  LayoutDashboard,
  LogOut,
  KeyRound,
  Eye,
  EyeOff,
  Lock,
  UserRound,
} from "lucide";

const glyph = (icon, size = 17) =>
  createElement(icon, {
    width: size,
    height: size,
    "stroke-width": 1.8,
    "aria-hidden": "true",
  }).outerHTML;

export function remembered(key, fallback = "") {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}

export function saveRemembered(key, value) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {}
}

export function passwordField(name, label, attrs = "") {
  return `<label>${label}<span class="password-wrap"><input name="${name}" type="password" ${attrs}><button type="button" class="password-toggle" aria-label="Show password" aria-pressed="false">${glyph(Eye, 18)}</button></span></label>`;
}

export function wirePasswordToggles(root) {
  for (const button of root.querySelectorAll(".password-toggle")) {
    button.onclick = () => {
      const input = button.previousElementSibling;
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      button.setAttribute("aria-pressed", String(show));
      button.setAttribute("aria-label", show ? "Hide password" : "Show password");
      button.innerHTML = glyph(show ? EyeOff : Eye, 18);
      input.focus();
    };
  }
}

export function avatar(person, esc) {
  const name = person?.name || "Guest";
  return person?.avatar
    ? `<img class="avatar" src="${esc(person.avatar)}" alt="">`
    : `<span class="avatar initial" aria-hidden="true">${esc(Array.from(name)[0].toUpperCase())}</span>`;
}

export function submit(form, action, busyLabel) {
  form.onsubmit = async (event) => {
    event.preventDefault();
    const status = form.querySelector("[role=status]");
    const button = form.querySelector("[type=submit]");
    const original = button.textContent;
    button.disabled = true;
    if (busyLabel) button.textContent = busyLabel;
    status.textContent = "";
    try {
      await action(new FormData(form));
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
      if (busyLabel) button.textContent = original;
    }
  };
}

const status = '<p class="form-message" role="status"></p>';
const save = (label) =>
  `<button type="submit" class="btn dark">${label}</button>${status}`;

export function account(main, state, { api, esc }) {
  const params = new URLSearchParams(location.search);
  const next = /^\/post\/[a-z0-9][a-z0-9-]{0,99}$/.test(params.get("next"))
    ? params.get("next")
    : "";
  const suffix = next ? "&next=" + encodeURIComponent(next) : "";
  const registering = state.registration && params.get("mode") === "register";
  if (!state.member) {
    const savedEmail = remembered("mde:lastMemberEmail");
    main.innerHTML = `<section class="account-card auth-card surface">
      <div class="auth-head">
        <span class="auth-badge">${glyph(UserRound, 15)} Reader account</span>
        <h1>${registering ? "Create an account" : "Welcome back"}</h1>
        <p>${registering ? "Join the conversation and save your likes across devices." : "Sign in to comment, manage your profile, and sync your likes."}</p>
      </div>
      ${state.registration ? `<div class="auth-tabs" role="tablist"><a href="?mode=login${suffix}" aria-current="${!registering ? "page" : "false"}">Sign in</a><a href="?mode=register${suffix}" aria-current="${registering ? "page" : "false"}">Create account</a></div>` : ""}
      <form>${registering ? '<label>Display name<input name="name" required maxlength="80" autocomplete="nickname" placeholder="Your name"></label>' : ""}
      <label>Email<input name="email" type="email" maxlength="254" autocomplete="username" required value="${registering ? "" : esc(savedEmail)}" placeholder="you@example.com"></label>
      ${passwordField("password", "Password", `minlength="8" maxlength="128" required autocomplete="${registering ? "new-password" : "current-password"}" placeholder="${registering ? "At least 8 characters" : "Enter your password"}"`)}
      <label class="remember-check"><input type="checkbox" name="remember" checked><span><strong>Keep me signed in</strong><small>Stay signed in on this device for 30 days</small></span></label>
      <button type="submit" class="btn dark auth-submit">${registering ? "Create account" : "Sign in"}</button>${status}</form>
      <div class="auth-foot"><a class="text-link" href="/">← Back to site</a><a class="text-link" href="/admin">Workspace sign in</a></div>
    </section>`;
    const form = main.querySelector("form");
    wirePasswordToggles(form);
    const focusTarget = registering
      ? form.elements.name
      : savedEmail
        ? form.elements.password
        : form.elements.email;
    focusTarget?.focus();
    submit(
      form,
      async (data) => {
        const emailValue = String(data.get("email") || "").trim();
        await api("account/" + (registering ? "register" : "login"), "POST", {
          ...Object.fromEntries(data),
          remember: data.has("remember"),
        });
        saveRemembered("mde:lastMemberEmail", emailValue);
        location.href = next || "/account";
      },
      registering ? "Creating account…" : "Signing in…",
    );
    return;
  }

  const member = state.member;
  main.innerHTML = `<div class="account-page"><div class="dashboard-title"><div><h1>Your account</h1><p>${esc(member.email)}</p></div><button id="member-logout" class="btn">Sign out</button></div>
      <div class="account-grid"><section class="surface"><h2>Profile</h2>
      <div class="avatar-tools">${avatar(member, esc)}<div><button id="add-avatar" class="btn">Upload photo</button>
      ${member.avatar ? '<button id="remove-avatar" class="btn">Remove</button>' : ""}<input hidden type="file" accept="image/jpeg,image/png,image/webp"><p>JPEG, PNG or WebP · Up to 2 MB</p></div></div>
      <p id="avatar-status" role="status"></p>
      <form id="profile"><label>Display name<input name="name" required maxlength="80" value="${esc(member.name)}" autocomplete="nickname"></label>
      <label>Bio<textarea name="bio" maxlength="500" rows="4">${esc(member.bio)}</textarea></label>${save("Save profile")}</form></section>
      <section class="surface"><h2>Change password</h2><form id="password">
      ${passwordField("current", "Current password", 'autocomplete="current-password" required maxlength="128"')}
      ${passwordField("password", "New password", 'autocomplete="new-password" required minlength="8" maxlength="128"')}
      ${save("Update password")}</form></section></div>
      <section class="surface liked-section" id="liked-section"><h2>Liked articles</h2><div id="liked-list"><p class="empty">Loading…</p></div></section></div>`;
  const select = (selector) => main.querySelector(selector);
  wirePasswordToggles(select("#password"));
  api("account/likes")
    .then((likedPosts) => {
      const box = select("#liked-list");
      box.innerHTML = likedPosts.length
        ? likedPosts
            .map(
              (item) =>
                `<a class="post-row" href="/post/${item.slug}"><img src="${esc(item.cover || "/art/form.svg")}" alt="" loading="lazy"><span><strong>${esc(item.title)}</strong><small>${esc(item.topic)} · ${esc(item.date)}</small></span></a>`,
            )
            .join("")
        : '<p class="empty">Articles you like will appear here.</p>';
    })
    .catch(() => {
      select("#liked-list").innerHTML =
        '<p class="empty">Unable to load liked articles.</p>';
    });
  select("#member-logout").onclick = async () => {
    await api("account/logout", "POST", {});
    location.href = "/";
  };
  submit(select("#profile"), async (data) => {
    await api("account/profile", "PATCH", Object.fromEntries(data));
    const name = data.get("name").trim();
    const initial = main.querySelector(".initial");
    if (initial) initial.textContent = Array.from(name)[0].toUpperCase();
    select("#profile [role=status]").textContent = "Profile saved.";
  });
  submit(select("#password"), async (data) => {
    await api("account/password", "POST", Object.fromEntries(data));
    select("#password").reset();
    select("#password [role=status]").textContent = "Password updated.";
  });
  const file = select("[type=file]");
  const upload = select("#add-avatar");
  const remove = select("#remove-avatar");
  upload.onclick = () => file.click();
  async function updateAvatar(method, image) {
    upload.disabled = true;
    if (remove) remove.disabled = true;
    const message = select("#avatar-status");
    message.textContent = "";
    try {
      await api("account/avatar", method, image);
      location.reload();
    } catch (error) {
      message.textContent = error.message;
      upload.disabled = false;
      if (remove) remove.disabled = false;
      file.value = "";
    }
  }
  file.onchange = () => {
    if (file.files.length) updateAvatar("POST", file.files[0]);
  };
  if (remove) remove.onclick = () => updateAvatar("DELETE", {});
}

export function dashboard(tab, posts, comments, { icon, admin }) {
  const sections = [
    ["posts", "Posts", FileText],
    ["pages", "Pages", Files],
    ["media", "Media", Image],
    ["comments", "Comments", MessageSquare],
    ["members", "Members", Users],
    ["writers", "Writers", Users],
    ["history", "History", History],
    ["settings", "Settings", Settings],
    ["theme", "Themes", Palette],
    ["password", "My password", KeyRound],
  ].filter(([key]) => admin || ["posts", "history", "password"].includes(key));
  const pending = comments.filter(
    (comment) => comment.status === "pending",
  ).length;
  const published = posts.filter((post) => post.status === "published").length;
  const cta =
    tab === "pages"
      ? '<a class="btn accent" href="/admin?tab=pages&editPage=">＋ New page</a>'
      : '<a class="btn accent" href="/admin?edit=">＋ New post</a>';
  return `<div class="dashboard-shell"><aside class="dashboard-sidebar surface">
    <div class="sidebar-label">${icon(LayoutDashboard, 16)} Workspace</div>
    <nav aria-label="Admin navigation">${sections.map(([key, label, glyph]) => `<a href="/admin${key === "posts" ? "" : "?tab=" + key}" ${tab === key ? 'aria-current="page"' : ""}>${icon(glyph, 17)} ${label}${key === "comments" && pending ? `<small>${pending}</small>` : ""}</a>`).join("")}</nav>
    <div class="sidebar-actions"><a href="/">${icon(BookOpen, 17)} View site</a><button id="logout">${icon(LogOut, 17)} Sign out</button></div>
    </aside><div class="dashboard-content">
    <div class="dashboard-title"><h1>${sections.find(([name]) => name === tab)?.[1] ?? "Posts"}</h1>${cta}</div>
    ${
      tab === "posts"
        ? `<div class="dashboard-stats">${[
            ["Published", published],
            ["Drafts", posts.length - published],
            ...(admin ? [["Pending comments", pending]] : []),
          ]
            .map(
              ([label, count]) =>
                `<div class="surface"><span>${label}</span><strong>${count}</strong></div>`,
            )
            .join("")}</div>`
        : ""
    }
    <section id="panel"></section></div></div>`;
}

export async function adminSettings(panel, { api, esc }) {
  const settings = await api("admin/settings");
  const { site, comments, members } = settings;
  const zones = [
    ...new Set([
      site.timezone,
      "UTC",
      ...(Intl.supportedValuesOf?.("timeZone") ?? ["Asia/Bangkok"]),
    ]),
  ].sort();
  const flag = (name, label, hint, enabled) =>
    `<label class="setting-toggle"><span><strong>${label}</strong><small>${hint}</small></span><input type="checkbox" name="${name}" ${enabled ? "checked" : ""}></label>`;
  panel.innerHTML = `<form class="settings-form">
    <section class="surface"><h2>Site identity</h2><div class="form-grid">
    <label>Site name<input name="name" maxlength="100" required value="${esc(site.name)}"></label>
    <label>Default author<input name="author" maxlength="90" required value="${esc(site.author)}"></label>
    <label class="full">Site description (SEO &amp; RSS)<textarea name="about" maxlength="1000" rows="3">${esc(site.about)}</textarea></label>
    <label>Date locale<input name="locale" required value="${esc(site.locale)}" placeholder="en-US"></label>
    <label>Time zone<select name="timezone">${zones.map((zone) => `<option ${zone === site.timezone ? "selected" : ""}>${esc(zone)}</option>`).join("")}</select></label>
    <label class="full">Site URL (SEO, canonical &amp; RSS)<input name="url" type="url" maxlength="300" value="${esc(site.url || "")}" placeholder="https://example.com"></label>
    <label class="full">Google Analytics 4 ID<input name="analyticsId" maxlength="32" value="${esc(site.analyticsId || "")}" placeholder="G-XXXXXXXXXX" autocomplete="off" spellcheck="false"></label></div></section>
    <section class="surface"><h2>Membership &amp; comments</h2>
    ${flag("registration", "Allow registration", "Visitors can create a member account.", members.registration)}
    ${flag("enabled", "Enable comments", "Show the discussion and allow new comments.", comments.enabled)}
    ${flag("requireLogin", "Require sign-in to comment", "Only signed-in members can submit a comment.", comments.requireLogin)}
    ${flag("moderate", "Approve comments before publishing", "New comments wait in the moderation queue.", comments.moderate)}</section>
    <div class="settings-actions">${save("Save settings")}</div></form>`;
  const form = panel.querySelector("form");
  submit(form, async (data) => {
    await api("admin/settings", "PUT", {
      site: Object.fromEntries(
        [
          "name",
          "author",
          "about",
          "locale",
          "timezone",
          "url",
          "analyticsId",
        ].map((key) => [key, data.get(key) ?? ""]),
      ),
      comments: Object.fromEntries(
        ["enabled", "requireLogin", "moderate"].map((key) => [
          key,
          data.has(key),
        ]),
      ),
      members: { registration: data.has("registration") },
    });
    location.reload();
  });
}

export async function adminMembers(panel, { api, esc }) {
  const members = await api("admin/members");
  panel.innerHTML = `<div class="surface collection"><div class="collection-controls"><input type="search" aria-label="Search members" placeholder="Search name or email"></div><div class="member-list"></div></div>`;
  const search = panel.querySelector("input");
  const list = panel.querySelector(".member-list");
  function render() {
    list.innerHTML =
      members
        .filter((m) =>
          `${m.name} ${m.email}`
            .toLowerCase()
            .includes(search.value.trim().toLowerCase()),
        )
        .map(
          (m) => `
      <details class="member-row"><summary>${avatar(m, esc)}<span><strong>${esc(m.name)}</strong><small>${esc(m.email)}</small></span>
      <span class="pill ${m.status === "active" ? "positive" : ""}">${esc(m.status)}</span></summary>
      <form data-id="${esc(m.id)}"><div class="form-grid"><label>Display name<input name="name" maxlength="80" required value="${esc(m.name)}"></label>
      <label>Status<select name="status"><option value="active">Active</option><option value="suspended" ${m.status === "suspended" ? "selected" : ""}>Suspended</option></select></label>
      <label class="full">Bio<textarea name="bio" maxlength="500" rows="3">${esc(m.bio)}</textarea></label></div>
      ${m.avatar ? '<label class="inline-check"><input type="checkbox" name="removeAvatar"> Remove avatar</label>' : ""}${save("Save member")}</form></details>`,
        )
        .join("") || '<p class="empty">No members found.</p>';
    for (const form of list.querySelectorAll("form"))
      submit(form, async (data) => {
        const person = await api("admin/members/" + form.dataset.id, "PATCH", {
          ...Object.fromEntries(data),
          removeAvatar: data.has("removeAvatar"),
        });
        members[members.findIndex((m) => m.id === person.id)] = person;
        render();
        list.querySelector(`[data-id="${person.id}"]`).closest("details").open =
          true;
        list.querySelector(
          `[data-id="${person.id}"] [role=status]`,
        ).textContent = "Member updated.";
      });
  }
  search.oninput = render;
  render();
}

export async function adminWriters(panel, { api, esc }) {
  const writers = await api("admin/writers");
  panel.innerHTML = `<form id="new-writer" class="surface staff-form"><h2>Add writer</h2>
    <div class="form-grid">
    <label>Display name<input name="name" required maxlength="90"></label>
    <label>Username<input name="username" required minlength="2" maxlength="64" autocomplete="off"></label>
    <label>Initial password<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="new-password"></label>
    <label class="inline-check"><input name="canPublish" type="checkbox"> Allow this writer to publish</label></div>
    ${save("Create writer")}</form><div class="surface collection staff-list"></div>`;
  const list = panel.querySelector(".staff-list");
  function render() {
    list.innerHTML = writers
      .map((writer) =>
        writer.role === "admin"
          ? `<div class="post-row"><span><strong>${esc(writer.name)}</strong><small>${esc(writer.username)}</small></span><span class="pill positive">Administrator</span></div>`
          : `<details class="member-row"><summary>${avatar(writer, esc)}<span><strong>${esc(writer.name)}</strong><small>${esc(writer.username)} · ${writer.can_publish ? "Can publish" : "Draft access"}</small></span><span class="pill ${writer.status === "active" ? "positive" : ""}">${esc(writer.status)}</span></summary>
    <form data-id="${esc(writer.id)}"><div class="form-grid">
    <label>Name<input name="name" required maxlength="90" value="${esc(writer.name)}"></label>
    <label>Status<select name="status"><option value="active">Active</option><option value="suspended" ${writer.status === "suspended" ? "selected" : ""}>Suspended</option></select></label>
    <label>Reset password<input name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" placeholder="Optional"></label>
    <label class="inline-check"><input name="canPublish" type="checkbox" ${writer.can_publish ? "checked" : ""}> Allow publishing</label></div>
    ${save("Save writer")}</form></details>`,
      )
      .join("");
    for (const form of list.querySelectorAll("form"))
      submit(form, async (data) => {
        const writer = await api("admin/writers/" + form.dataset.id, "PATCH", {
          ...Object.fromEntries(data),
          canPublish: data.has("canPublish"),
        });
        writers[writers.findIndex((row) => row.id === writer.id)] = writer;
        render();
        const updated = list.querySelector(`[data-id="${writer.id}"]`);
        updated.closest("details").open = true;
        updated.querySelector("[role=status]").textContent = "Writer updated.";
      });
  }
  const create = panel.querySelector("#new-writer");
  submit(create, async (data) => {
    const writer = await api("admin/writers", "POST", {
      ...Object.fromEntries(data),
      canPublish: data.has("canPublish"),
    });
    writers.push(writer);
    render();
    create.reset();
    create.querySelector("[role=status]").textContent = "Writer created.";
  });
  render();
}

export function staffPassword(panel, api) {
  panel.innerHTML = `<form class="surface staff-form"><h2>Change password</h2>
    ${passwordField("current", "Current password", 'maxlength="128" required autocomplete="current-password"')}
    ${passwordField("password", "New password", 'minlength="8" maxlength="128" required autocomplete="new-password"')}
    ${save("Update password")}</form>`;
  const form = panel.querySelector("form");
  wirePasswordToggles(form);
  submit(form, async (data) => {
    await api("admin/password", "POST", Object.fromEntries(data));
    form.reset();
    form.querySelector("[role=status]").textContent = "Password updated.";
  }, "Updating…");
}

export async function adminMedia(panel, { api, esc, notice }) {
  let items = await api("admin/media");
  panel.innerHTML = `<div class="media-shell">
    <div class="media-dropzone surface" id="media-dropzone">
      <div><strong>Drop images here, paste from clipboard, or browse</strong><small>JPEG, PNG, or WebP · Up to 6 MB each · Duplicate files are automatically deduplicated</small></div>
      <button type="button" class="btn dark" id="upload-media">Upload images</button>
      <input type="file" id="media-file" hidden multiple accept="image/jpeg,image/png,image/webp">
    </div>
    <div class="surface collection">
      <div class="collection-controls media-toolbar">
        <input type="search" aria-label="Search media" placeholder="Search title, alt text, filename, or article…">
        <select aria-label="Filter media" id="media-filter">
          <option value="all">All media</option>
          <option value="uploaded">Uploaded</option>
          <option value="used">Used</option>
          <option value="unused">Unused</option>
          <option value="builtin">Built-in art</option>
        </select>
        <span class="media-summary" id="media-summary"></span>
      </div>
      <div class="media-grid"></div>
    </div>
    <dialog id="media-dialog"></dialog>
  </div>`;
  const dropzone = panel.querySelector("#media-dropzone");
  const search = panel.querySelector('input[type="search"]');
  const filter = panel.querySelector("#media-filter");
  const summary = panel.querySelector("#media-summary");
  const fileInput = panel.querySelector("#media-file");
  const uploadBtn = panel.querySelector("#upload-media");
  const grid = panel.querySelector(".media-grid");
  const modal = panel.querySelector("#media-dialog");

  const formatSize = (bytes) =>
    bytes < 1024
      ? bytes + " B"
      : bytes < 1048576
        ? (bytes / 1024).toFixed(1) + " KB"
        : (bytes / 1048576).toFixed(2) + " MB";

  const mdSnippet = (item) =>
    `![${(item.alt || item.title || "").replace(/[\[\]]/g, "")}](${item.url})`;

  function updateSummary() {
    const uploaded = items.filter((i) => !i.builtin);
    const unused = uploaded.filter((i) => !i.usedBy.length).length;
    const totalBytes = uploaded.reduce((sum, i) => sum + i.size, 0);
    summary.textContent = `${uploaded.length} uploaded · ${formatSize(totalBytes)}${unused ? ` · ${unused} unused` : ""}`;
  }

  function draw() {
    updateSummary();
    const q = search.value.trim().toLowerCase();
    const mode = filter.value;
    const visible = items.filter((item) => {
      if (mode === "uploaded" && item.builtin) return false;
      if (mode === "builtin" && !item.builtin) return false;
      if (mode === "used" && !item.usedBy.length) return false;
      if (mode === "unused" && (item.builtin || item.usedBy.length > 0))
        return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.alt.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.usedBy.some((u) => u.title.toLowerCase().includes(q))
      );
    });
    grid.innerHTML =
      visible
        .map((item) => {
          const dims =
            item.width && item.height ? `${item.width}×${item.height} · ` : "";
          const badge = item.builtin
            ? '<span class="media-badge">Built-in</span>'
            : item.usedBy.length
              ? `<span class="media-badge used">Used (${item.usedBy.length})</span>`
              : '<span class="media-badge unused">Unused</span>';
          return `<div class="media-card">
        <button type="button" class="media-thumb" data-inspect="${esc(item.url)}" aria-label="Inspect ${esc(item.title)}"><img src="${esc(item.url)}" alt="${esc(item.alt)}" loading="lazy">${badge}</button>
        <div class="media-info">
          <strong title="${esc(item.title)}">${esc(item.title)}</strong>
          <small>${dims}${formatSize(item.size)}</small>
          <div class="media-actions">
            <button type="button" class="btn" data-copy-md="${esc(item.url)}" title="Copy Markdown snippet">Copy MD</button>
            <button type="button" class="btn" data-copy-url="${esc(item.url)}" title="Copy URL">URL</button>
            <button type="button" class="btn" data-inspect="${esc(item.url)}" title="Details &amp; edit">Edit</button>
          </div>
        </div>
      </div>`;
        })
        .join("") ||
      '<p class="empty">No matching media found. Drop or upload an image above to add it to your library.</p>';
  }

  function openInspector(item) {
    const dims =
      item.width && item.height ? `${item.width} × ${item.height} px · ` : "";
    const usageHtml = item.usedBy.length
      ? `<ul class="media-usage">${item.usedBy
          .map(
            (u) =>
              `<li><a class="text-link" href="/admin?${u.kind === "page" ? "tab=pages&editPage=" : "edit="}${esc(u.slug)}">${u.kind === "page" ? "Page" : "Post"}: ${esc(u.title)}</a></li>`,
          )
          .join("")}</ul>`
      : '<p class="media-unused-note">Not referenced by any post or page yet.</p>';
    modal.innerHTML = `<div class="media-modal">
      <div class="media-modal-head"><h3>${esc(item.title)}</h3><button type="button" id="close-media" aria-label="Close">✕</button></div>
      <div class="media-modal-preview"><img src="${esc(item.url)}" alt="${esc(item.alt)}"></div>
      <p class="media-modal-meta"><code>${esc(item.url)}</code> · ${dims}${formatSize(item.size)}</p>
      ${
        item.builtin
          ? `<p class="media-unused-note">Built-in starter illustration. Ready to use in any post or page.</p>`
          : `<form id="media-meta-form">
        <label>Title<input name="title" required maxlength="120" value="${esc(item.title)}"></label>
        <label>Alt text (for accessibility &amp; SEO)<input name="alt" maxlength="240" value="${esc(item.alt)}" placeholder="Describe this image…"></label>
        <div class="media-modal-actions">
          <button type="submit" class="btn dark">Save details</button>
          <button type="button" class="btn" id="delete-media-item">Delete file</button>
        </div>
        <p class="form-message" role="status"></p>
      </form>`
      }
      <div class="media-usage-box"><strong>Used in</strong>${usageHtml}</div>
    </div>`;
    modal.showModal();
    modal.querySelector("#close-media").onclick = () => modal.close();
    const form = modal.querySelector("#media-meta-form");
    if (form) {
      submit(
        form,
        async (data) => {
          const updated = await api(
            "admin/media/" + encodeURIComponent(item.name),
            "PATCH",
            Object.fromEntries(data),
          );
          const idx = items.findIndex((x) => x.name === item.name);
          if (idx >= 0) items[idx] = { ...items[idx], ...updated };
          draw();
          notice?.("Media details saved");
          modal.close();
        },
        "Saving…",
      );
      modal.querySelector("#delete-media-item").onclick = async () => {
        const warn = item.usedBy.length
          ? `This image is used in ${item.usedBy.length} post/page(s). Delete it anyway?`
          : "Permanently delete this image file?";
        if (!confirm(warn)) return;
        await api(
          "admin/media/" + encodeURIComponent(item.name),
          "DELETE",
          {},
        );
        items = items.filter((x) => x.name !== item.name);
        draw();
        modal.close();
        notice?.("Image deleted");
      };
    }
  }

  async function uploadFiles(fileList) {
    const valid = [...fileList].filter((f) => f.type.startsWith("image/"));
    if (!valid.length) return;
    uploadBtn.disabled = true;
    uploadBtn.textContent = `Uploading (${valid.length})…`;
    let added = 0;
    let dupes = 0;
    try {
      for (const file of valid) {
        const res = await api("admin/media", "POST", file);
        if (res.duplicate) dupes++;
        else added++;
      }
      items = await api("admin/media");
      draw();
      if (added && dupes)
        notice?.(`Uploaded ${added} image(s), reused ${dupes} duplicate(s)`);
      else if (dupes)
        notice?.(`Image already in library — reused existing file`);
      else notice?.(`Uploaded ${added} image${added === 1 ? "" : "s"}`);
    } finally {
      uploadBtn.disabled = false;
      uploadBtn.textContent = "Upload images";
      fileInput.value = "";
    }
  }

  search.oninput = filter.onchange = draw;
  uploadBtn.onclick = () => fileInput.click();
  fileInput.onchange = () => uploadFiles(fileInput.files);
  dropzone.ondragover = (e) => {
    e.preventDefault();
    dropzone.classList.add("dragging");
  };
  dropzone.ondragleave = () => dropzone.classList.remove("dragging");
  dropzone.ondrop = (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragging");
    uploadFiles(e.dataTransfer.files);
  };
  panel.addEventListener("paste", (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) uploadFiles(files);
  });

  grid.onclick = async (event) => {
    const inspect = event.target.closest("[data-inspect]");
    if (inspect) {
      const item = items.find((i) => i.url === inspect.dataset.inspect);
      if (item) openInspector(item);
      return;
    }
    const copyMd = event.target.closest("[data-copy-md]");
    if (copyMd) {
      const item = items.find((i) => i.url === copyMd.dataset.copyMd);
      if (item) {
        try {
          await navigator.clipboard.writeText(mdSnippet(item));
          notice?.("Markdown copied");
        } catch {
          notice?.(mdSnippet(item));
        }
      }
      return;
    }
    const copyUrl = event.target.closest("[data-copy-url]");
    if (copyUrl) {
      try {
        await navigator.clipboard.writeText(copyUrl.dataset.copyUrl);
        notice?.("Image URL copied");
      } catch {
        notice?.(copyUrl.dataset.copyUrl);
      }
    }
  };
  draw();
}

export function workspaceSignIn(main, { api, esc }) {
  const savedUser = remembered("mde:lastStaffUser", "admin");
  main.innerHTML = `<section class="surface account-card auth-card">
    <div class="auth-head">
      <span class="auth-badge">${glyph(Lock, 15)} Workspace</span>
      <h1>Workspace sign in</h1>
      <p>Sign in to publish articles, moderate comments, and customize your blog.</p>
    </div>
    <form>
      <label>Username<input name="username" value="${esc(savedUser)}" required autocomplete="username" placeholder="admin"></label>
      ${passwordField("password", "Password", 'required autocomplete="current-password" placeholder="Enter your password"')}
      <label class="remember-check"><input type="checkbox" name="remember" checked><span><strong>Keep me signed in</strong><small>Stay signed in on this device for 30 days</small></span></label>
      <button type="submit" class="btn dark auth-submit">Sign in</button>
      <p class="form-message" role="status"></p>
    </form>
    <div class="auth-foot"><a class="text-link" href="/">← Back to site</a><a class="text-link" href="/account">Reader sign in</a></div>
  </section>`;
  const form = main.querySelector("form");
  wirePasswordToggles(form);
  (savedUser ? form.elements.password : form.elements.username)?.focus();
  submit(
    form,
    async (data) => {
      const user = String(data.get("username") || "").trim();
      await api("login", "POST", {
        ...Object.fromEntries(data),
        remember: data.has("remember"),
      });
      saveRemembered("mde:lastStaffUser", user);
      location.reload();
    },
    "Signing in…",
  );
}
