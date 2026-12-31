import { romanize } from "thai-rtgs";

export function titleSlug(title) {
  const normalized = title.normalize("NFC");
  const latin = /[ก-๛]/.test(normalized) ? romanize(normalized) : normalized;
  return latin
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, 100)
    .replace(/-$/, "");
}
