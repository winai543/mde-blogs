export const presets = {
  journal: {
    name: "Journal",
    description: "Warm paper, terracotta and serif headlines",
    light: {
      background: "#fdfcf8",
      surface: "#ffffff",
      text: "#202421",
      accent: "#b53d1a",
    },
    dark: {
      background: "#191b18",
      surface: "#232620",
      text: "#f5efe4",
      accent: "#ff9d77",
    },
    heading: "serif",
    body: "sans",
  },
  forest: {
    name: "Forest",
    description: "Muted green with generous reading space",
    light: {
      background: "#f2f5ee",
      surface: "#ffffff",
      text: "#1c3027",
      accent: "#25634b",
    },
    dark: {
      background: "#14211b",
      surface: "#1d3027",
      text: "#eaf5ec",
      accent: "#8ed7ab",
    },
    heading: "serif",
    body: "sans",
  },
  studio: {
    name: "Studio",
    description: "Cool neutrals, cobalt and sans-serif headlines",
    light: {
      background: "#f4f6fc",
      surface: "#ffffff",
      text: "#17243d",
      accent: "#294eb5",
    },
    dark: {
      background: "#151c2c",
      surface: "#202a40",
      text: "#eef3ff",
      accent: "#a9bfff",
    },
    heading: "sans",
    body: "sans",
  },
  ink: {
    name: "Ink",
    description: "Monochrome with serif typography",
    light: {
      background: "#f5f3ef",
      surface: "#ffffff",
      text: "#242321",
      accent: "#49433e",
    },
    dark: {
      background: "#181818",
      surface: "#242424",
      text: "#f5f2ed",
      accent: "#d8d0c4",
    },
    heading: "serif",
    body: "serif",
  },
  ocean: {
    name: "Ocean",
    description: "Clean coastal tones with crisp teal accents",
    light: {
      background: "#f3f7f8",
      surface: "#ffffff",
      text: "#162a33",
      accent: "#0e6b7c",
    },
    dark: {
      background: "#121d22",
      surface: "#1a2a31",
      text: "#eaf4f6",
      accent: "#6dd0e0",
    },
    heading: "sans",
    body: "sans",
  },
  slate: {
    name: "Slate",
    description: "Neutral graphite with editorial violet accents",
    light: {
      background: "#f6f6f8",
      surface: "#ffffff",
      text: "#1f2328",
      accent: "#5b45c2",
    },
    dark: {
      background: "#16171b",
      surface: "#21232a",
      text: "#f1f2f5",
      accent: "#b5a6ff",
    },
    heading: "serif",
    body: "sans",
  },
};

export const colorFields = {
  background: "Page background",
  surface: "Cards and form fields",
  text: "Text",
  accent: "Accent",
};

export const googleFonts = {
  // Thai + Latin (Google Fonts)
  "Noto Serif Thai": { category: "serif", group: "thai" },
  "IBM Plex Sans Thai": { category: "sans-serif", group: "thai" },
  Prompt: { category: "sans-serif", group: "thai" },
  Sarabun: { category: "sans-serif", group: "thai" },
  Kanit: { category: "sans-serif", group: "thai" },
  Anuphan: { category: "sans-serif", group: "thai" },
  "Noto Sans Thai": { category: "sans-serif", group: "thai" },
  Pridi: { category: "serif", group: "thai" },
  Mitr: { category: "sans-serif", group: "thai" },
  "Chakra Petch": { category: "sans-serif", group: "thai" },
  Krub: { category: "sans-serif", group: "thai" },
  // Editorial Latin (paired with Noto Sans Thai fallback)
  "Playfair Display": { category: "serif", group: "latin" },
  Lora: { category: "serif", group: "latin" },
  Merriweather: { category: "serif", group: "latin" },
  Newsreader: { category: "serif", group: "latin" },
  Fraunces: { category: "serif", group: "latin" },
  Inter: { category: "sans-serif", group: "latin" },
  "Plus Jakarta Sans": { category: "sans-serif", group: "latin" },
  "DM Sans": { category: "sans-serif", group: "latin" },
  "Space Grotesk": { category: "sans-serif", group: "latin" },
  "JetBrains Mono": { category: "monospace", group: "latin" },
};

export const fontPairings = [
  {
    name: "Editorial Thai",
    heading: "Noto Serif Thai",
    body: "Sarabun",
  },
  {
    name: "Modern Thai",
    heading: "Prompt",
    body: "IBM Plex Sans Thai",
  },
  {
    name: "Classic Journal",
    heading: "Playfair Display",
    body: "Inter",
  },
  {
    name: "Clean Studio",
    heading: "Space Grotesk",
    body: "Anuphan",
  },
];

export const defaultTheme = {
  preset: "journal",
  mode: "light",
  allowSwitch: true,
  heading: "serif",
  body: "sans",
  fontSize: "standard",
  readingWidth: "standard",
  corners: "soft",
  layout: "grid",
  featured: true,
  light: {},
  dark: {},
};

export const choices = {
  mode: { light: "Light", dark: "Dark", system: "Follow device" },
  heading: { serif: "System Serif", sans: "System Sans" },
  body: { serif: "System Serif", sans: "System Sans" },
  fontSize: { small: "Compact", standard: "Standard", large: "Large" },
  readingWidth: { compact: "Compact", standard: "Standard", wide: "Wide" },
  corners: { square: "Square", soft: "Soft", round: "Rounded" },
  layout: { grid: "Grid", list: "List" },
};

const FONT_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 ]{0,48}[A-Za-z0-9]?$/;

export function isValidFont(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  return (
    trimmed === "serif" ||
    trimmed === "sans" ||
    Object.hasOwn(googleFonts, trimmed) ||
    FONT_NAME_RE.test(trimmed)
  );
}

export function palette(theme, mode) {
  return { ...presets[theme.preset][mode], ...theme[mode] };
}

export function contrast(a, b) {
  const luminance = (hex) =>
    hex
      .slice(1)
      .match(/../g)
      .reduce((sum, part, i) => {
        const channel = parseInt(part, 16) / 255;
        const linear =
          channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4;
        return sum + linear * [0.2126, 0.7152, 0.0722][i];
      }, 0);
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function validateTheme(input) {
  if (!input || !Object.hasOwn(presets, input.preset))
    throw new Error("Choose a valid preset.");
  const theme = { preset: input.preset };
  for (const [name, allowed] of Object.entries(choices)) {
    if (name === "heading" || name === "body") {
      const value = typeof input[name] === "string" ? input[name].trim() : "";
      if (!isValidFont(value))
        throw new Error("Choose a valid Google Font name for " + name + ".");
      theme[name] = value;
      continue;
    }
    const raw =
      name === "fontSize" && input[name] === undefined
        ? defaultTheme.fontSize
        : input[name];
    if (!Object.hasOwn(allowed, raw))
      throw new Error("Choose a valid " + name + ".");
    theme[name] = raw;
  }
  for (const name of ["allowSwitch", "featured"]) {
    if (typeof input[name] !== "boolean")
      throw new Error("Invalid theme setting.");
    theme[name] = input[name];
  }
  for (const mode of ["light", "dark"]) {
    const overrides = input[mode];
    if (!overrides || typeof overrides !== "object" || Array.isArray(overrides))
      throw new Error("Choose a valid palette.");
    theme[mode] = {};
    for (const key of Object.keys(overrides)) {
      const value = overrides[key];
      if (
        !Object.hasOwn(colorFields, key) ||
        typeof value !== "string" ||
        !/^#[0-9a-f]{6}$/i.test(value)
      )
        throw new Error("Colors must use six-digit hex values.");
      if (value.toLowerCase() !== presets[theme.preset][mode][key])
        theme[mode][key] = value.toLowerCase();
    }
  }
  return theme;
}

export function contrastScore(theme, mode) {
  const { text, background, surface } = palette(theme, mode);
  return Math.min(contrast(text, background), contrast(text, surface));
}

export function contrastIssue(theme) {
  for (const mode of ["light", "dark"]) {
    if (contrastScore(theme, mode) < 4.5)
      return `${mode === "light" ? "Light" : "Dark"} palette needs at least 4.5:1 contrast between text and both backgrounds.`;
  }
  return "";
}

export function themeColor(theme, mode) {
  return palette(theme, mode === "dark" ? "dark" : "light").background;
}

const builtinFonts = {
  sans: 'Arial,"Noto Sans Thai Variable",sans-serif',
  serif: 'Georgia,"Noto Sans Thai Variable",serif',
};

export function fontStack(value) {
  if (Object.hasOwn(builtinFonts, value)) return builtinFonts[value];
  const category = googleFonts[value]?.category || "sans-serif";
  return `"${value}","Noto Sans Thai Variable",${category}`;
}

export function googleFontsUrl(theme) {
  const families = [
    ...new Set(
      [theme?.heading, theme?.body].filter(
        (name) => name && !Object.hasOwn(builtinFonts, name),
      ),
    ),
  ];
  if (!families.length) return "";
  const query = families
    .map(
      (name) =>
        "family=" +
        encodeURIComponent(name).replace(/%20/g, "+") +
        ":wght@400;500;600;700",
    )
    .join("&");
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

function colorRules(theme, mode) {
  const { background, surface, text, accent } = palette(theme, mode);
  const onAccent =
    contrast(accent, "#ffffff") >= contrast(accent, "#000000")
      ? "#ffffff"
      : "#000000";
  const link =
    Math.min(contrast(accent, background), contrast(accent, surface)) >= 4.5
      ? accent
      : text;
  return `color-scheme:${mode};--page:${background};--surface:${surface};--ink:${text};--brand:${accent};--on-brand:${onAccent};--link:${link};`;
}

export function themeCSS(theme) {
  const widths = { compact: "660px", standard: "790px", wide: "940px" };
  const radii = { square: "3px", soft: "16px", round: "28px" };
  const sizes = {
    small: { body: "15px", article: "17px" },
    standard: { body: "16px", article: "18px" },
    large: { body: "17.5px", article: "20px" },
  };
  const scale = sizes[theme.fontSize] || sizes.standard;
  return `.public-theme{--heading-font:${fontStack(theme.heading)};--body-font:${fontStack(theme.body)};--body-size:${scale.body};--article-size:${scale.article};--reading-width:${widths[theme.readingWidth]};--theme-radius:${radii[theme.corners]};${colorRules(theme, theme.mode === "dark" ? "dark" : "light")}}
@media(prefers-color-scheme:dark){.public-theme[data-theme-mode="system"]{${colorRules(theme, "dark")}}}
.public-theme[data-theme-mode="dark"]{${colorRules(theme, "dark")}}
.public-theme[data-theme-mode="light"]{${colorRules(theme, "light")}}`;
}

export function displayMode(theme, preference) {
  return theme.allowSwitch && Object.hasOwn(choices.mode, preference)
    ? preference
    : theme.mode;
}

export function resolvedMode(mode, prefersDark) {
  return mode === "system" ? (prefersDark ? "dark" : "light") : mode;
}
