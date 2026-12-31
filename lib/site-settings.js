import { defaultTheme, validateTheme, contrastIssue } from "../themes.js";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { check, field } from "./posts.js";

export function siteSettings(config) {
  const filename = join(config.dataDir, "site-settings.json");
  const sections = ["site", "comments", "members"];
  let theme = validateTheme({ ...defaultTheme, ...config.theme });
  if (existsSync(filename)) {
    const saved = JSON.parse(readFileSync(filename, "utf8"));
    for (const section of sections)
      Object.assign(config[section], saved[section]);
    if (saved.theme) theme = validateTheme({ ...defaultTheme, ...saved.theme });
  }
  check(!contrastIssue(theme), contrastIssue(theme));
  function persist(sections, selectedTheme) {
    writeFileSync(
      filename + ".tmp",
      JSON.stringify({ ...sections, theme: selectedTheme }, null, 2) + "\n",
      { mode: 0o600 },
    );
    renameSync(filename + ".tmp", filename);
  }
  function updateTheme(input) {
    let candidate;
    try {
      candidate = validateTheme(input);
    } catch (error) {
      check(false, error.message);
    }
    const issue = contrastIssue(candidate);
    check(!issue, issue);
    persist(get(), candidate);
    theme = candidate;
    return theme;
  }
  const get = () =>
    Object.fromEntries(sections.map((section) => [section, config[section]]));
  function update(input) {
    const rawUrl = field(input?.site?.url ?? "", 300, true).replace(/\/+$/, "");
    if (rawUrl) {
      let parsed;
      try {
        parsed = new URL(rawUrl);
      } catch {
        check(false, "Site URL must be a valid http:// or https:// URL");
      }
      check(
        ["http:", "https:"].includes(parsed.protocol) &&
          !parsed.search &&
          !parsed.hash,
        "Site URL must be a valid http:// or https:// URL",
      );
    }
    const rawAnalyticsId = field(input?.site?.analyticsId ?? "", 32, true).toUpperCase();
    if (rawAnalyticsId) {
      check(
        /^G-[A-Z0-9]{4,20}$/.test(rawAnalyticsId),
        "Use a valid Google Analytics 4 Measurement ID (e.g. G-XXXXXXXXXX)",
      );
    }
    const site = {
      name: field(input?.site?.name, 100),
      author: field(input?.site?.author, 90),
      about: field(input?.site?.about, 1000, true),
      locale: field(input?.site?.locale, 50),
      timezone: field(input?.site?.timezone, 100),
      url: rawUrl,
      analyticsId: rawAnalyticsId,
    };
    try {
      check(
        Intl.DateTimeFormat.supportedLocalesOf([site.locale]).length,
        "Unsupported locale",
      );
      new Intl.DateTimeFormat(site.locale, { timeZone: site.timezone });
      check(!/^[+-]/.test(site.timezone));
    } catch {
      check(false, "Use a supported locale and an IANA time zone");
    }
    function flags(section, keys) {
      return Object.fromEntries(
        keys.map((key) => {
          const value = input?.[section]?.[key];
          check(typeof value === "boolean", "Invalid setting");
          return [key, value];
        }),
      );
    }
    const next = {
      site,
      comments: flags("comments", ["enabled", "moderate", "requireLogin"]),
      members: flags("members", ["registration"]),
    };
    persist(next, theme);
    for (const section of sections)
      Object.assign(config[section], next[section]);
    return get();
  }
  return { get, update, getTheme: () => theme, updateTheme };
}
