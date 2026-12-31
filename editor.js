import { datePicker } from "./calendar.js";
import { titleSlug } from "./slug.js";
import {
  EditorView,
  keymap,
  placeholder,
  drawSelection,
  highlightActiveLine,
} from "@codemirror/view";
import {
  history,
  historyKeymap,
  defaultKeymap,
  undo,
  redo,
  undoDepth,
  redoDepth,
  indentWithTab,
} from "@codemirror/commands";
import {
  openSearchPanel,
  searchKeymap,
  highlightSelectionMatches,
} from "@codemirror/search";
import {
  syntaxHighlighting,
  defaultHighlightStyle,
} from "@codemirror/language";
import { markdown } from "@codemirror/lang-markdown";
import { GFM } from "@lezer/markdown";
import {
  Undo2,
  Redo2,
  Bold,
  Italic,
  Strikethrough,
  Highlighter,
  Code,
  SquareCode,
  List,
  ListOrdered,
  ListChecks,
  Quote,
  Link,
  ImagePlus,
  Table2,
  Minus,
  Blocks,
  Maximize2,
  Minimize2,
  Columns2,
  PenLine,
  Eye,
  Keyboard,
  Search,
  PanelRight,
  UploadCloud,
  Trash2,
  Save,
  ChevronDown,
  ArrowLeft,
  X,
} from "lucide";
import { format } from "./markdown.js";
import "./editor.css";

const tools = [
  [
    ["Undo", Undo2, "Z"],
    ["Redo", Redo2, "Shift+Z"],
  ],
  [
    ["Bold", Bold, "B"],
    ["Italic", Italic, "I"],
    ["Strikethrough", Strikethrough, "Shift+X"],
    ["Highlight", Highlighter],
  ],
  [
    ["Bullet list", List],
    ["Numbered list", ListOrdered],
    ["Checklist", ListChecks],
    ["Quote", Quote],
  ],
  [
    ["Inline code", Code],
    ["Code block", SquareCode],
    ["Link", Link, "K"],
    ["Image", ImagePlus],
    ["Table", Table2],
    ["Divider", Minus],
  ],
  [["Find and replace", Search, "F"]],
];
const components = [
  "Notice",
  "Card",
  "Tabs",
  "Disclosure",
  "Two columns",
  "Timeline",
  "Hero",
  "Attributed quote",
  "Badge",
  "Tag",
  "Keyboard key",
  "Spoiler",
  "Metric",
  "Progress",
  "Chart",
  "Flowchart",
  "Mermaid",
  "Math",
];
const accept = "image/jpeg,image/webp,image/png";
const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";

export function mountEditor(
  panel,
  p,
  { api, esc, icon, notice, site, staff, writers, readerMode, kind = "post" },
) {
  const isPage = kind === "page";
  const noun = isPage ? "page" : "post";
  const backHref = isPage ? "/admin?tab=pages" : "/admin";
  const apiBase = isPage ? "admin/pages/" : "admin/posts/";
  document.body.classList.add("composing");
  document.title =
    (p.slug ? `Edit ${noun}` : `New ${noun}`) + " · " + document.title;
  const button = (name, i, key = "") =>
    `<button type="button" data-tool="${name}" aria-label="${name}" title="${name}${key ? " (" + mod + key + ")" : ""}">${icon(i, 17)}</button>`;
  const picker = (label, items, decoration) =>
    `<label class="picker">${decoration}${label}${icon(ChevronDown, 14)}<select aria-label="${label}"><option value="">${label}</option>${items.map((n) => `<option value="${n}">${/^H\d$/.test(n) ? "Heading " + n[1] : n}</option>`).join("")}</select></label>`;
  const selectField = (select, variant = "") =>
    `<span class="editor-select ${variant}">${select}${icon(ChevronDown, 16)}</span>`;
  const field = (name, label, max, type = "text") =>
    `<label>${label}<input name="${name}" type="${type}" maxlength="${max}" value="${esc(p[name])}" ${name === "cover" ? 'placeholder="https://…"' : "required"}></label>`;
  const admin = staff.role === "admin";
  const canPublish = admin || !!staff.can_publish;
  const locked = !isPage && !canPublish && p.status === "published";
  const viewUrl =
    p.slug && p.status === "published"
      ? isPage
        ? "/" + p.slug
        : "/post/" + p.slug
      : "";
  panel.innerHTML = `
 <div class="compose-head">
 <a href="${backHref}">${icon(ArrowLeft)} ${isPage ? "Pages" : "Posts"}</a><span class="breadcrumb-divider">/</span><strong>${p.slug ? `Edit ${noun}` : `New ${noun}`}</strong>
 <small id="save-state"></small>
 ${viewUrl ? `<a class="btn" href="${viewUrl}" target="_blank" rel="noopener">View ↗</a>` : ""}
 <button id="toggle-details" aria-label="${isPage ? "Page" : "Post"} settings" aria-expanded="true" title="${isPage ? "Page" : "Post"} settings">${icon(PanelRight)}</button>
 ${selectField(`<select ${locked ? "disabled" : ""} form="details" name="status" aria-label="${isPage ? "Page" : "Post"} status"><option value="draft">Draft</option>${canPublish || locked ? `<option value="published" ${p.status === "published" ? "selected" : ""}>Published</option>` : ""}</select>`, "status-select")}
 <button form="details" id="save" ${locked ? "disabled" : ""} class="btn accent" title="${mod}S">${icon(Save, 16)} Save ${noun}</button>
 </div>
 <div class="compose-grid">
 <section class="paper">
 <textarea form="details" required rows="1" maxlength="180" name="title" placeholder="${isPage ? "Page title" : "Post title"}" aria-label="Title">${esc(p.title)}</textarea>
 <div class="workspace">
 <div class="viewbar"><strong>Markdown</strong><div class="modes">${[
   ["Write", PenLine],
   ["Split", Columns2],
   ["Preview", Eye],
 ]
   .map(
     ([name, i]) =>
       `<button id="${name.toLowerCase()}" data-mode="${name}">${icon(i, 15)}${name}</button>`,
   )
   .join(
     "",
   )}</div>${button("Keyboard shortcuts", Keyboard)}${button("Focus mode", Maximize2)}</div>
 <div class="formatbar" role="group" aria-label="Formatting">
 ${tools.map((group, i) => `<div>${i === 1 ? picker("Style", ["Paragraph", "H1", "H2", "H3", "H4", "H5", "H6"], "") : ""}${group.map((args) => button(...args)).join("")}</div>`).join("")}
 ${picker("MDE", components, icon(Blocks, 16))}
 </div>
 <div class="panes"><div id="source"></div><article aria-label="Preview"></article></div>
 <div class="stats"><span id="stats"></span><span id="position"></span></div>
 </div>
 </section>
 <form id="details">
 <h3>${isPage ? "Page settings" : "Post settings"}</h3>
 <div class="slug-field">
 <label for="slug">URL slug</label>
 ${p.slug ? "" : '<button type="button" id="auto-slug" title="Generate from title using Thai romanization">Use title</button>'}
 <input id="slug" name="slug" required maxlength="100" value="${esc(p.slug)}" placeholder="${isPage ? "about-us" : "my-first-post"}" spellcheck="false" ${p.slug ? "readonly" : ""}>
 </div>
 ${
   isPage
     ? `<label class="inline-check"><input type="checkbox" name="showInNav" ${p.showInNav ? "checked" : ""}> Show in navigation menu</label>
 <label class="inline-check"><input type="checkbox" name="showInFooter" ${p.showInFooter ? "checked" : ""}> Show in footer</label>
 <label>Menu order<input name="navOrder" type="number" min="0" max="999" value="${esc(p.navOrder ?? 10)}"></label>
 <div class="cover-field"><strong>Cover image (optional)</strong>
 <button id="upload-cover" type="button"><img hidden alt="Cover preview"><span>${icon(UploadCloud, 20)} Upload cover</span></button>
 <button id="choose-cover" type="button" class="btn choose-library-btn">${icon(ImagePlus, 15)} Choose from Media Library</button>
 <input type="file" hidden accept="${accept}">
 ${field("cover", "Cover URL", 2048)}</div>
 <label>SEO description<textarea name="description" rows="4" maxlength="500" placeholder="A short summary for search engines and social sharing…">${esc(p.description)}</textarea></label>`
     : `${field("topic", "Topic", 50)}
 ${admin ? field("author", "Byline", 90) : `<label>Byline<input name="author" readonly value="${esc(p.author || staff.name)}"></label>`}
 ${admin ? `<label>Assigned writer${selectField(`<select name="writerId"><option value="">Unassigned</option>${p.writerId && !writers.some((w) => w.id === p.writerId) ? `<option selected value="${esc(p.writerId)}">Unavailable account</option>` : ""}${writers.map((w) => `<option value="${esc(w.id)}" ${p.writerId === w.id ? "selected" : ""}>${esc(w.name)} · ${esc(w.username)}${w.status === "suspended" ? " (suspended)" : ""}</option>`).join("")}</select>`)}</label>` : ""}
 ${locked ? "<p>Published post. An administrator or a writer with publishing access can edit it.</p>" : ""}
 <div class="date-field"><label for="post-date">Publication date</label>
 <div><input id="post-date" name="date" required maxlength="10" pattern="[0-9]{4}-[0-9]{2}-[0-9]{2}" placeholder="YYYY-MM-DD" value="${esc(p.date)}"><button class="btn" type="button" aria-haspopup="dialog">Calendar</button></div></div>
 <div class="cover-field"><strong>Cover image</strong>
 <button id="upload-cover" type="button"><img hidden alt="Cover preview"><span>${icon(UploadCloud, 20)} Upload cover</span></button>
 <button id="choose-cover" type="button" class="btn choose-library-btn">${icon(ImagePlus, 15)} Choose from Media Library</button>
 <input type="file" hidden accept="${accept}">
 ${field("cover", "Cover URL", 2048)}</div>
 <label>Excerpt<textarea name="excerpt" rows="4" maxlength="500" placeholder="A short summary for the article list…">${esc(p.excerpt)}</textarea></label>`
 }
 ${p.version && !locked ? '<button type="button" id="delete">' + icon(Trash2, 15) + ` Delete ${noun}</button>` : ""}
 </form></div>
 <dialog id="editor-dialog"></dialog>`;
  const $ = (selector) => panel.querySelector(selector);
  const f = $("#details"),
    fields = f.elements,
    article = $("article"),
    space = $(".workspace"),
    modal = $("#editor-dialog"),
    save = $("#save");
  if (fields.writerId)
    fields.writerId.addEventListener("change", () => {
      const writer = writers.find((w) => w.id === fields.writerId.value);
      if (writer) fields.author.value = writer.name;
    });
  if (fields.date) datePicker(fields.date, site.locale, site.timezone);
  let mode = "Write",
    dirty = false,
    busy = false,
    previewTimer,
    revision = 0,
    uploads = 0;
  const key = "mde:edit:" + location.search;
  const data = () => ({
    ...Object.fromEntries(new FormData(f)),
    ...(isPage
      ? {
          showInNav: Boolean(fields.showInNav?.checked),
          showInFooter: Boolean(fields.showInFooter?.checked),
          navOrder: Number(fields.navOrder?.value || 10),
        }
      : {}),
    body: view.state.doc.toString(),
  });
  const state = $("#save-state");
  function changed() {
    dirty = true;
    state.textContent = "Unsaved changes";
    clearTimeout(backupTimer);
    backupTimer = setTimeout(backup, 500);
  }
  let backupTimer;
  function backup() {
    if (!dirty) return;
    try {
      sessionStorage.setItem(
        key,
        JSON.stringify({ version: p.version, post: data(), manual }),
      );
      state.textContent = "Saved in this tab";
    } catch {
      state.textContent = "Unsaved changes";
    }
  }
  window.addEventListener("beforeunload", (e) => {
    if (dirty || uploads) {
      backup();
      e.preventDefault();
      e.returnValue = true;
    }
  });
  function done() {
    dirty = false;
    clearTimeout(backupTimer);
    try {
      sessionStorage.removeItem(key);
    } catch {}
    location.href = backHref;
  }
  function refreshCover() {
    const image = $("#upload-cover img"),
      url = fields.cover.value.trim();
    image.hidden = true;
    if (!/^(https:\/\/|\/(art|media)\/)/.test(url)) {
      image.removeAttribute("src");
      return;
    }
    image.onload = () => (image.hidden = false);
    image.onerror = () => (image.hidden = true);
    image.src = url;
  }
  function sizeTitle() {
    const input = fields.title;
    input.style.height = "auto";
    input.style.height = input.scrollHeight + "px";
  }
  new ResizeObserver(sizeTitle).observe($(".viewbar"));
  fields.title.addEventListener("input", sizeTitle);
  fields.title.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      switchMode("Write");
      view.focus();
    }
  });
  let manual = !!p.slug;
  function syncSlug() {
    if (p.slug) return;
    fields.slug.value = titleSlug(
      manual ? fields.slug.value : fields.title.value,
    );
    fields.slug.setCustomValidity(
      fields.slug.value ? "" : "Enter a title or a valid URL slug",
    );
  }
  if (!p.slug) {
    $("#auto-slug").onclick = () => {
      manual = false;
      syncSlug();
      changed();
    };
    fields.slug.onblur = () => {
      syncSlug();
      if (dirty) backup();
    };
  }
  panel.addEventListener("input", (e) => {
    if (!e.target.name || e.target.form !== f || e.target.type === "file")
      return;
    if (e.target === fields.slug) {
      manual = !!fields.slug.value.trim();
      fields.slug.setCustomValidity("");
    }
    if (e.target === fields.title && !manual) syncSlug();
    if (e.target === fields.cover) refreshCover();
    changed();
  });
  function schedule(delay = 220) {
    clearTimeout(previewTimer);
    const id = ++revision;
    if (mode === "Write") return;
    previewTimer = setTimeout(async () => {
      try {
        const { render } = await import("./reader.js");
        if (id !== revision) return;
        const top = article.scrollTop;
        const source = view.state.doc.toString();
        if (source.trim()) render(source, article, readerMode);
        else article.textContent = "Your preview will appear here.";
        article.scrollTop = top;
      } catch (error) {
        if (id === revision) article.textContent = error.message;
      }
    }, delay);
  }
  function switchMode(next) {
    mode = next;
    space.dataset.layout = mode;
    $("#source").hidden = mode === "Preview";
    $(".formatbar").hidden = mode === "Preview";
    article.hidden = mode === "Write";
    for (const b of panel.querySelectorAll("[data-mode]"))
      b.setAttribute("aria-pressed", b.dataset.mode === mode);
    view.requestMeasure();
    schedule(0);
  }
  function update(editor) {
    const { doc, selection } = editor.state;
    const cursor = selection.main.head,
      line = doc.lineAt(cursor);
    $("#position").textContent =
      `Ln ${line.number} · Col ${cursor - line.from + 1}`;
    $("#stats").textContent =
      `${doc.length.toLocaleString()} characters · ${Math.ceil(doc.length / 1050)} min read`;
    $('[data-tool="Undo"]').disabled = !undoDepth(editor.state);
    $('[data-tool="Redo"]').disabled = !redoDepth(editor.state);
  }
  function apply(command, options) {
    const { from, to } = view.state.selection.main;
    const edit = format(view.state.doc.toString(), from, to, command, options);
    view.dispatch({ ...edit, scrollIntoView: true, userEvent: "input.format" });
    view.focus();
  }
  const shortcuts = tools.flat().filter((t) => t[2]);
  const view = new EditorView({
    parent: $("#source"),
    doc: p.body || "",
    extensions: [
      EditorView.contentAttributes.of({
        "aria-label": "Markdown source",
        spellcheck: "false",
      }),
      EditorView.lineWrapping,
      placeholder("Start writing in Markdown…"),
      history(),
      drawSelection(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      markdown({ extensions: GFM }),
      syntaxHighlighting(defaultHighlightStyle),
      keymap.of([
        ...shortcuts.map(([name, , k]) => ({
          key:
            "Mod-" + k.replace("+", "-").replace(/.$/, (c) => c.toLowerCase()),
          run: () => {
            run(name);
            return true;
          },
        })),
        ...historyKeymap,
        ...searchKeymap,
        ...defaultKeymap,
        indentWithTab,
      ]),
      EditorView.updateListener.of((u) => {
        if (u.docChanged) {
          changed();
          schedule();
        }
        if (u.docChanged || u.selectionSet) update(u.view);
      }),
      EditorView.domEventHandlers({ paste: insertFile, drop: insertFile }),
    ],
  });
  view.scrollDOM.addEventListener("scroll", () => {
    if (mode !== "Split") return;
    const area = view.scrollDOM;
    const range = area.scrollHeight - area.clientHeight;
    if (range > 0)
      article.scrollTop =
        ((article.scrollHeight - article.clientHeight) * area.scrollTop) /
        range;
  });
  function insertFile(event) {
    const files = (event.clipboardData || event.dataTransfer)?.files;
    if (!files?.length) return false;
    event.preventDefault();
    if (event.type === "drop") {
      const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
      if (pos != null) view.dispatch({ selection: { anchor: pos } });
    }
    upload(files[0], false);
    return true;
  }
  async function upload(file, cover, caption = "") {
    if (!file) return;
    if (!accept.split(",").includes(file.type) || file.size > 6 * 1024 * 1024) {
      notice("Choose a JPEG, PNG or WebP up to 6 MB");
      return;
    }
    if (uploads || busy) {
      notice("Please wait for the current operation");
      return;
    }
    uploads++;
    save.disabled = true;
    const initial = view.state;
    state.textContent = "Uploading…";
    try {
      const { url } = await api("admin/media", "POST", file);
      if (cover) {
        fields.cover.value = url;
        refreshCover();
        changed();
      } else {
        if (mode === "Preview") switchMode("Write");
        if (initial !== view.state)
          view.dispatch({
            selection: { anchor: view.state.selection.main.head },
          });
        apply("Image", {
          url,
          text:
            caption ||
            initial.sliceDoc(
              initial.selection.main.from,
              initial.selection.main.to,
            ) ||
            file.name.replace(/\.[^.]+$/, ""),
        });
      }
    } finally {
      uploads--;
      save.disabled = locked;
      state.textContent = dirty ? "Unsaved changes" : "";
    }
  }
  function popup(title, html, wide = false) {
    modal.classList.toggle("media-picker-dialog", wide);
    modal.innerHTML = `<div class="row"><h3>${title}</h3><button aria-label="Close">${icon(X)}</button></div>${html}`;
    modal.querySelector("button").onclick = () => modal.close();
    modal.onclose = () => {
      modal.classList.remove("media-picker-dialog");
      if (mode !== "Preview") view.focus();
    };
    modal.showModal();
  }
  async function openMediaPicker(forCover = false) {
    const { from, to } = view.state.selection.main;
    const selectedText = forCover ? "" : view.state.sliceDoc(from, to);
    popup(
      forCover ? "Choose cover image" : "Insert image from Media Library",
      `<div class="picker-bar">
        <input type="search" id="picker-search" placeholder="Search media library…" aria-label="Search media">
        <button type="button" class="btn dark" id="picker-upload">${icon(UploadCloud, 15)} Upload</button>
        <input type="file" id="picker-file" hidden accept="${accept}">
      </div>
      ${forCover ? "" : `<label class="picker-alt">Alternative text (optional)<input id="picker-alt" value="${esc(selectedText)}" placeholder="Leave blank to use image's saved alt text"></label>`}
      <div class="picker-grid" id="picker-grid"><p class="empty">Loading media…</p></div>
      ${
        forCover
          ? ""
          : `<details class="picker-url-box"><summary>Or insert from external URL</summary>
          <form id="picker-url-form">
            <label>Image URL<input required name="url" placeholder="https://…"></label>
            <button class="btn dark" type="submit">Insert URL</button>
          </form></details>`
      }`,
      true,
    );
    const grid = modal.querySelector("#picker-grid");
    const search = modal.querySelector("#picker-search");
    const uploadBtn = modal.querySelector("#picker-upload");
    const fileInput = modal.querySelector("#picker-file");
    const altInput = modal.querySelector("#picker-alt");
    let items = [];

    function selectImage(url, defaultAlt = "") {
      modal.close();
      if (forCover) {
        fields.cover.value = url;
        refreshCover();
        changed();
      } else {
        if (mode === "Preview") switchMode("Write");
        apply("Image", {
          url,
          text: altInput?.value.trim() || defaultAlt || url,
        });
      }
    }

    function draw() {
      const q = search.value.trim().toLowerCase();
      const filtered = items.filter(
        (item) =>
          !q ||
          item.title.toLowerCase().includes(q) ||
          item.alt.toLowerCase().includes(q) ||
          item.name.toLowerCase().includes(q),
      );
      grid.innerHTML =
        filtered
          .map(
            (item) => `<button type="button" class="picker-tile" data-url="${esc(item.url)}" data-alt="${esc(item.alt || item.title)}">
          <img src="${esc(item.url)}" alt="${esc(item.alt)}" loading="lazy">
          <span><strong>${esc(item.title)}</strong>${item.width ? `<small>${item.width}×${item.height}</small>` : item.builtin ? "<small>Built-in</small>" : ""}</span>
        </button>`,
          )
          .join("") || '<p class="empty">No matching images. Upload one above.</p>';
    }

    search.oninput = draw;
    grid.onclick = (event) => {
      const tile = event.target.closest(".picker-tile");
      if (tile) selectImage(tile.dataset.url, tile.dataset.alt);
    };
    uploadBtn.onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const file = fileInput.files[0];
      if (!file) return;
      uploadBtn.disabled = true;
      try {
        const res = await api("admin/media", "POST", file);
        selectImage(res.url, res.alt || res.title);
      } finally {
        uploadBtn.disabled = false;
        fileInput.value = "";
      }
    };
    const urlForm = modal.querySelector("#picker-url-form");
    if (urlForm) {
      urlForm.onsubmit = (e) => {
        e.preventDefault();
        const value = urlForm.elements.url.value.trim();
        if (!/^(https?:\/\/[^\s]+|\/(?!\/).+)$/i.test(value)) {
          urlForm.elements.url.setCustomValidity("Enter a valid image URL");
          urlForm.elements.url.reportValidity();
          return;
        }
        selectImage(value, "");
      };
    }
    try {
      items = await api("admin/media");
      draw();
    } catch (error) {
      grid.innerHTML = `<p class="empty">${esc(error.message)}</p>`;
    }
  }
  function linkDialog(image) {
    if (image) return openMediaPicker(false);
    const { from, to } = view.state.selection.main;
    popup(
      "Insert link",
      `<form>
   <label>Link text<input name="caption" value="${esc(view.state.sliceDoc(from, to))}"></label>
   <label>URL<input required name="url" placeholder="https://…" autofocus></label>
   <button class="btn dark">Insert</button>
   </form>`,
    );
    const form = modal.querySelector("form"),
      url = form.elements.url;
    form.onsubmit = (e) => {
      e.preventDefault();
      const value = url.value.trim();
      if (
        !/^(https?:\/\/[^\s]+|\/(?!\/).+|#[^\s]+|mailto:[^\s]+)$/i.test(value)
      ) {
        url.setCustomValidity(
          "Use a web address, local path, email link or anchor",
        );
        url.reportValidity();
        return;
      }
      modal.close();
      apply("Link", {
        url: value,
        text: form.elements.caption.value || value,
      });
    };
    url.oninput = () => url.setCustomValidity("");
  }
  function run(name) {
    if (name === "Focus mode") {
      const on = document.body.classList.toggle("focused");
      if (on && mode !== "Preview") view.focus();
      $('[data-tool="Focus mode"]').innerHTML = icon(
        on ? Minimize2 : Maximize2,
      );
      $('[data-tool="Focus mode"]').setAttribute("aria-pressed", on);
      view.requestMeasure();
      return;
    }
    if (name === "Keyboard shortcuts")
      return popup(
        name,
        [...shortcuts, ["Save post", null, "S"]]
          .map(
            ([label, , k]) =>
              `<div class="entry">${label}<kbd>${mod + k}</kbd></div>`,
          )
          .join("") +
          "<p>Paste or drop an image into the editor to upload it. Press Esc to leave focus mode.</p>",
      );
    if (name === "Image" || name === "Link")
      return linkDialog(name === "Image");
    if (name === "Find and replace") return openSearchPanel(view);
    if (name === "Undo" || name === "Redo") {
      (name === "Undo" ? undo : redo)(view);
      view.focus();
      return;
    }
    apply(name);
  }
  for (const b of panel.querySelectorAll("[data-tool]"))
    b.onclick = () => run(b.dataset.tool);
  for (const b of panel.querySelectorAll("[data-mode]"))
    b.onclick = () => switchMode(b.dataset.mode);
  for (const select of panel.querySelectorAll(".picker select"))
    select.onchange = () => {
      if (select.value) run(select.value);
      select.value = "";
    };
  const file = f.querySelector("[type=file]");
  $("#upload-cover").onclick = () => file.click();
  $("#choose-cover").onclick = () => openMediaPicker(true);
  file.onchange = () => {
    upload(file.files[0], true);
    file.value = "";
  };
  $("#upload-cover").ondragover = (e) => e.preventDefault();
  $("#upload-cover").ondrop = (e) => {
    e.preventDefault();
    upload(e.dataTransfer.files[0], true);
  };
  const toggle = $("#toggle-details");
  function details(open) {
    f.hidden = !open;
    toggle.setAttribute("aria-expanded", open);
    view.requestMeasure();
  }
  toggle.onclick = () => details(f.hidden);
  f.addEventListener("invalid", () => details(true), true);
  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]")) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      if (!busy && !uploads) {
        syncSlug();
        if (!f.checkValidity() && document.body.classList.contains("focused"))
          run("Focus mode");
        f.requestSubmit();
      }
    }
    if (
      e.key === "Escape" &&
      document.body.classList.contains("focused") &&
      !e.defaultPrevented
    )
      run("Focus mode");
  });
  if (p.version && !locked)
    $("#delete").onclick = async () => {
      if (
        !busy &&
        !uploads &&
        confirm(`Archive this file and remove the ${noun}?`)
      ) {
        busy = true;
        try {
          await api(apiBase + p.slug, "DELETE", { version: p.version });
          done();
        } finally {
          busy = false;
        }
      }
    };
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (busy || uploads || locked) return;
    syncSlug();
    if (!f.reportValidity()) return;
    const input = data();
    if (!input.body.trim() || input.body.length > 500000) {
      switchMode("Write");
      view.focus();
      notice("Write between 1 and 500,000 characters");
      return;
    }
    busy = true;
    save.disabled = true;
    panel.inert = true;
    try {
      await api(apiBase + input.slug, "PUT", {
        ...input,
        version: p.version,
      });
      done();
    } finally {
      busy = false;
      save.disabled = locked;
      panel.inert = false;
    }
  };
  update(view);
  refreshCover();
  switchMode("Write");
  try {
    const previous = JSON.parse(sessionStorage.getItem(key));
    if (previous && previous.version === p.version) {
      const bar = document.createElement("div");
      bar.className = "restore";
      bar.innerHTML =
        "Unsaved edits from this tab <button>Restore</button><button>Discard</button>";
      $(".paper").prepend(bar);
      bar.firstElementChild.onclick = () => {
        if (dirty && !confirm("Replace your current changes?")) return;
        for (const [name, value] of Object.entries(previous.post))
          if (fields[name] && name !== "body") {
            if (fields[name].type === "checkbox")
              fields[name].checked = Boolean(value);
            else fields[name].value = value;
          }
        manual =
          !!p.slug ||
          (previous.manual ??
            fields.slug.value !== titleSlug(fields.title.value));
        syncSlug();
        sizeTitle();
        view.dispatch({
          changes: {
            from: 0,
            to: view.state.doc.length,
            insert: previous.post.body,
          },
        });
        refreshCover();
        changed();
        bar.remove();
      };
      bar.lastElementChild.onclick = () => {
        if (!dirty) sessionStorage.removeItem(key);
        bar.remove();
      };
    }
  } catch {}
}
