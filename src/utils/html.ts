import { load } from "cheerio";

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Converts HTML fragments to clean text while preserving word boundaries
 * across <br> and block-level tags so adjacent words are never glued together.
 */
export function htmlToText(rawHtml: string): string {
  if (!rawHtml) return "";
  const spaced = rawHtml
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, "\n");
  return load(spaced)
    .text()
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
