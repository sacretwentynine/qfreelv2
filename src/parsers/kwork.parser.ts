import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";
import { safeDate } from "../utils/date.js";

export const kworkParser: OrderParser = {
  source: "kwork",
  async parse() {
    const res = await fetch("https://kwork.ru/projects?c=41", {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        "X-Requested-With": "XMLHttpRequest",
        Accept: "application/json, text/javascript, */*; q=0.01",
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const json = (await res.json()) as any;
    const wants = json?.data?.wants ?? [];

    return wants
      .map((w: any): ParsedOrder => ({
        source: "kwork",
        externalId: String(w.id),
        url: `https://kwork.ru/projects/${w.id}/view`,
        title: String(w.name ?? "").trim(),
        description: load(String(w.description ?? ""))
          .text()
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 600),
        budget: w.priceLimit ? `${w.priceLimit} ₽` : null,
        tags: [],
        publishedAt: w.date_create
          ? safeDate(`${String(w.date_create).replace(" ", "T")}+03:00`)
          : null,
      }))
      .filter((o: ParsedOrder) => o.title && o.externalId);
  },
};
