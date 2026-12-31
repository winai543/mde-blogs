import {
  choices,
  colorFields,
  contrastIssue,
  contrastScore,
  defaultTheme,
  fontPairings,
  fontStack,
  googleFonts,
  googleFontsUrl,
  isValidFont,
  palette,
  presets,
  validateTheme,
} from "./themes.js";
import "./theme-admin.css";

const CUSTOM_FONT = "__custom__";
const thaiFonts = Object.entries(googleFonts)
  .filter(([, meta]) => meta.group === "thai")
  .map(([name]) => name);
const latinFonts = Object.entries(googleFonts)
  .filter(([, meta]) => meta.group === "latin")
  .map(([name]) => name);
const knownFonts = new Set(["serif", "sans", ...Object.keys(googleFonts)]);

function fontSelectMarkup(key, label) {
  const opt = (value, text = value) =>
    `<option value="${value}">${text}</option>`;
  return `<div class="font-control"><label>${label}<select data-font-select="${key}">
    <optgroup label="Thai + English (Google Fonts)">${thaiFonts.map((f) => opt(f)).join("")}</optgroup>
    <optgroup label="Editorial Latin (Google Fonts)">${latinFonts.map((f) => opt(f)).join("")}</optgroup>
    <optgroup label="System defaults">${opt("serif", "System Serif")}${opt("sans", "System Sans")}</optgroup>
    <optgroup label="Custom">${opt(CUSTOM_FONT, "Custom Google Font…")}</optgroup>
  </select></label>
  <input type="text" class="custom-font-input" data-font-custom="${key}" placeholder="Google Font name (e.g. Athiti)" maxlength="50" spellcheck="false" autocomplete="off" hidden></div>`;
}

export function themeAdmin(panel, { api, theme, posts, pages = [] }) {
  let saved = structuredClone(theme);
  let draft = structuredClone(saved);
  let paletteMode = "light";
  const select = (key, label) =>
    `<label>${label}<select name="${key}">${Object.entries(choices[key])
      .map(([value, label]) => `<option value="${value}">${label}</option>`)
      .join("")}</select></label>`;
  const article = posts.find((post) => post.status === "published");
  const customPages = pages.filter((p) => p.status === "published");
  const hasAbout = customPages.some((p) => p.slug === "about");
  panel.innerHTML = `<div class="theme-workspace">
  <form class="theme-form">
    <section class="surface"><h2>Style</h2><div class="preset-grid">
    ${Object.entries(presets)
      .map(
        ([key, preset]) =>
          `<button type="button" data-preset="${key}" title="${preset.description}"><span class="preset-swatches">${Object.values(
            preset.light,
          )
            .map((color) => `<i style="background:${color}"></i>`)
            .join("")}</span><strong>${preset.name}</strong><small>${preset.description}</small></button>`,
      )
      .join("")}</div>
    ${select("mode", "Default appearance")}
    <label class="inline-check"><input type="checkbox" name="allowSwitch"> Let readers switch appearance</label></section>
    <section class="surface"><div class="theme-section-head"><h2>Colors</h2><div class="theme-segments" role="group" aria-label="Palette"><button type="button" data-palette="light">Light</button><button type="button" data-palette="dark">Dark</button></div></div>
    <div class="color-grid">${Object.entries(colorFields)
      .map(
        ([key, label]) =>
          `<label>${label}<span class="color-picker"><input type="color" data-color="${key}" aria-label="${label}"><input type="text" class="color-hex" data-hex="${key}" aria-label="${label} hex" maxlength="7" spellcheck="false" autocomplete="off"></span></label>`,
      )
      .join("")}</div>
    <div class="theme-section-head"><button type="button" class="text-link" id="restore-colors">Restore preset colors</button><span class="pill" id="contrast-badge"></span></div></section>
    <section class="surface"><div class="theme-section-head"><h2>Google Fonts</h2><a class="text-link" href="https://fonts.google.com/" target="_blank" rel="noopener noreferrer">Browse fonts ↗</a></div>
    <div class="pairing-grid">${fontPairings
      .map(
        (pair, i) =>
          `<button type="button" data-pairing="${i}"><strong>${pair.name}</strong><small>${pair.heading} + ${pair.body}</small></button>`,
      )
      .join("")}</div>
    <div class="form-grid">${fontSelectMarkup("heading", "Headings font")}${fontSelectMarkup("body", "Body font")}${select("fontSize", "Text size")}</div>
    <div class="font-specimen" id="font-specimen"><strong>Editorial Heading · The Quick Brown Fox</strong><p>Clean, readable typography for long-form writing, essays, and documentation.</p></div></section>
    <section class="surface"><h2>Layout</h2><div class="form-grid">${select("readingWidth", "Reading width")}${select("corners", "Corners")}${select("layout", "Article list")}</div>
    <label class="inline-check"><input type="checkbox" name="featured"> Show featured article</label></section>
    <div class="theme-actions"><button type="submit" class="btn dark">Publish theme</button><button type="button" class="btn" id="discard-theme">Discard</button><button type="button" id="reset-theme" class="text-link">Reset to default</button><p role="status"></p></div>
  </form>
  <section class="surface preview-panel"><div class="theme-section-head"><h2>Live preview</h2><div class="theme-segments" role="group" aria-label="Preview device"><button type="button" data-device="desktop" aria-pressed="true">Desktop</button><button type="button" data-device="mobile" aria-pressed="false">Mobile</button></div></div>
  <label class="preview-route">Page<select aria-label="Preview page"><option value="/">Home</option><option value="/topics">Topics</option>${article ? `<option value="/post/${article.slug}">Article</option>` : ""}${!hasAbout ? '<option value="/about">About</option>' : ""}${customPages.map((p) => `<option value="/${p.slug}">Page: ${p.title.replace(/[<>&"]/g, "")}</option>`).join("")}<option value="/account">Account</option></select></label>
  <div class="preview-stage"><div class="preview-viewport"><iframe title="Blog theme preview"></iframe></div></div></section>
  </div>`;

  const form = panel.querySelector("form");
  const message = form.querySelector("[role=status]");
  const badge = form.querySelector("#contrast-badge");
  const specimen = form.querySelector("#font-specimen");
  const save = form.querySelector("[type=submit]");
  const discard = form.querySelector("#discard-theme");
  const iframe = panel.querySelector("iframe");
  const stage = panel.querySelector(".preview-stage");
  const viewport = panel.querySelector(".preview-viewport");
  let device = "desktop";
  let busy = false;
  const customMode = {
    heading: !knownFonts.has(draft.heading),
    body: !knownFonts.has(draft.body),
  };

  function syncAdminFonts() {
    const href = googleFontsUrl(draft);
    let link = document.getElementById("admin-google-fonts");
    if (!href) {
      link?.remove();
      return;
    }
    if (!link) {
      link = document.createElement("link");
      link.id = "admin-google-fonts";
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    if (link.href !== href) link.href = href;
  }

  function size() {
    const width = device === "mobile" ? 390 : 1200;
    const height = device === "mobile" ? 780 : 880;
    const scale = Math.min(stage.clientWidth / width, 1);
    iframe.style.width = width + "px";
    iframe.style.height = height + "px";
    iframe.style.transform = `scale(${scale})`;
    viewport.style.width = width * scale + "px";
    viewport.style.height = height * scale + "px";
  }
  new ResizeObserver(size).observe(stage);
  function sendPreview() {
    iframe.contentWindow?.postMessage(
      { type: "mde-theme-preview", theme: draft, mode: paletteMode },
      location.origin,
    );
  }
  function loadPage(value) {
    iframe.src = "/theme-preview?page=" + encodeURIComponent(value);
  }
  iframe.addEventListener("load", sendPreview);
  panel.querySelector(".preview-route select").onchange = (event) =>
    loadPage(event.target.value);
  loadPage("/");
  for (const button of panel.querySelectorAll("[data-device]")) {
    button.onclick = () => {
      device = button.dataset.device;
      for (const item of panel.querySelectorAll("[data-device]"))
        item.setAttribute("aria-pressed", item === button);
      size();
    };
  }

  const hasChanges = () =>
    JSON.stringify(validateTheme(draft)) !==
    JSON.stringify(validateTheme(saved));
  window.addEventListener("beforeunload", (event) => {
    if (hasChanges()) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  function sync(status = "") {
    for (const key of ["mode", "fontSize", "readingWidth", "corners", "layout"])
      form.elements[key].value = draft[key];
    for (const key of ["allowSwitch", "featured"])
      form.elements[key].checked = draft[key];
    for (const key of ["heading", "body"]) {
      const sel = form.querySelector(`[data-font-select="${key}"]`);
      const custom = form.querySelector(`[data-font-custom="${key}"]`);
      const isCustom = customMode[key] || !knownFonts.has(draft[key]);
      sel.value = isCustom ? CUSTOM_FONT : draft[key];
      custom.hidden = !isCustom;
      if (isCustom && document.activeElement !== custom)
        custom.value = knownFonts.has(draft[key]) ? "" : draft[key];
    }
    for (const button of form.querySelectorAll("[data-pairing]")) {
      const pair = fontPairings[Number(button.dataset.pairing)];
      button.setAttribute(
        "aria-pressed",
        String(draft.heading === pair.heading && draft.body === pair.body),
      );
    }
    for (const button of form.querySelectorAll("[data-preset]"))
      button.setAttribute(
        "aria-pressed",
        button.dataset.preset === draft.preset,
      );
    for (const button of form.querySelectorAll("[data-palette]"))
      button.setAttribute(
        "aria-pressed",
        button.dataset.palette === paletteMode,
      );
    const colors = palette(draft, paletteMode);
    for (const input of form.querySelectorAll("[data-color]")) {
      const value = colors[input.dataset.color];
      input.value = value;
      const hex = input.nextElementSibling;
      if (document.activeElement !== hex) hex.value = value;
    }
    syncAdminFonts();
    specimen.querySelector("strong").style.fontFamily = fontStack(draft.heading);
    specimen.querySelector("p").style.fontFamily = fontStack(draft.body);
    const ratio = contrastScore(draft, paletteMode);
    const grade = ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : "Low";
    badge.textContent = `Contrast ${ratio.toFixed(1)}:1 · ${grade}`;
    badge.className = "pill" + (ratio >= 4.5 ? " positive" : "");
    const issue = contrastIssue(draft);
    message.textContent =
      issue || status || (hasChanges() ? "Unpublished changes" : "");
    save.disabled = busy || !hasChanges() || !!issue;
    discard.disabled = busy || !hasChanges();
    sendPreview();
  }
  for (const button of form.querySelectorAll("[data-preset]")) {
    button.onclick = () => {
      const preset = presets[button.dataset.preset];
      if (draft.preset === button.dataset.preset) return;
      customMode.heading = false;
      customMode.body = false;
      draft = {
        ...draft,
        preset: button.dataset.preset,
        heading: preset.heading,
        body: preset.body,
        light: {},
        dark: {},
      };
      sync();
    };
  }
  for (const button of form.querySelectorAll("[data-pairing]")) {
    button.onclick = () => {
      const pair = fontPairings[Number(button.dataset.pairing)];
      customMode.heading = false;
      customMode.body = false;
      draft = { ...draft, heading: pair.heading, body: pair.body };
      sync();
    };
  }
  for (const button of form.querySelectorAll("[data-palette]")) {
    button.onclick = () => {
      paletteMode = button.dataset.palette;
      sync();
    };
  }
  form.oninput = (event) => {
    const input = event.target;
    if (input.dataset.color) {
      draft[paletteMode][input.dataset.color] = input.value;
      sync();
    } else if (input.dataset.hex) {
      const raw = input.value.trim();
      const normalized = raw.startsWith("#") ? raw : "#" + raw;
      if (/^#[0-9a-f]{6}$/i.test(normalized)) {
        draft[paletteMode][input.dataset.hex] = normalized.toLowerCase();
        sync();
      }
    } else if (input.dataset.fontSelect) {
      const key = input.dataset.fontSelect;
      if (input.value === CUSTOM_FONT) {
        customMode[key] = true;
        sync();
        form.querySelector(`[data-font-custom="${key}"]`).focus();
      } else {
        customMode[key] = false;
        draft[key] = input.value;
        sync();
      }
    } else if (input.dataset.fontCustom) {
      const key = input.dataset.fontCustom;
      const value = input.value.trim();
      if (value && isValidFont(value)) {
        draft[key] = value;
        sync();
      }
    } else if (input.name) {
      draft[input.name] =
        input.type === "checkbox" ? input.checked : input.value;
      sync();
    }
  };
  form.addEventListener("focusout", (event) => {
    if (event.target.dataset.hex) sync();
  });
  form.querySelector("#restore-colors").onclick = () => {
    draft[paletteMode] = {};
    sync();
  };
  form.querySelector("#reset-theme").onclick = () => {
    draft = structuredClone(defaultTheme);
    customMode.heading = false;
    customMode.body = false;
    paletteMode = "light";
    sync();
  };
  discard.onclick = () => {
    draft = structuredClone(saved);
    customMode.heading = !knownFonts.has(draft.heading);
    customMode.body = !knownFonts.has(draft.body);
    sync();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (busy || !hasChanges() || contrastIssue(draft)) return;
    busy = true;
    form.inert = true;
    try {
      saved = await api("admin/theme", "PUT", draft);
      draft = structuredClone(saved);
      sync("Theme published.");
    } catch (error) {
      sync(error.message);
    } finally {
      busy = false;
      form.inert = false;
      save.disabled = !hasChanges() || !!contrastIssue(draft);
      discard.disabled = !hasChanges();
    }
  };
  sync();
}
