import { parseDate } from "../utils/parseDate.js";
import { JsonOrder, OrderParser, ParsedOrder } from "./types.js";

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

    const json = (await res.json()) as JsonOrder;
    const wants = json?.data?.wants ?? [];

    return wants
      .map((w): ParsedOrder => ({
        source: "kwork",
        externalId: String(w.id),
        url: `https://kwork.ru/projects/${w.id}/view`,
        title: String(w.name ?? "").trim(),
        description: String(w.description ?? "")
          .trim()
          .slice(0, 600),
        budget: w.priceLimit ? `${w.priceLimit} ₽` : null,
        tags: [],
        publishedAt: parseDate(w.date_create),
      }))
      .filter((o) => o.title && o.externalId);
  },
};
