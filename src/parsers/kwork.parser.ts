import { z } from "zod";
import type { OrderParser, ParsedOrder } from "./types.js";
import { safeDate } from "../utils/date.js";
import { htmlToText } from "../utils/html.js";

const kworkWantSchema = z.object({
  id: z.union([z.number(), z.string()]),
  name: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  priceLimit: z.union([z.number(), z.string()]).optional().nullable(),
  date_create: z.string().optional().nullable(),
});

const kworkResponseSchema = z.object({
  data: z
    .object({
      wants: z.array(kworkWantSchema).optional(),
    })
    .optional(),
});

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

    const parsed = kworkResponseSchema.safeParse(await res.json());
    if (!parsed.success) {
      throw new Error("Kwork unexpected JSON payload");
    }
    const wants = parsed.data.data?.wants ?? [];

    return wants
      .map((w): ParsedOrder => ({
        source: "kwork",
        externalId: String(w.id),
        url: `https://kwork.ru/projects/${w.id}/view`,
        title: String(w.name ?? "").trim(),
        description: htmlToText(String(w.description ?? "")).slice(0, 600),
        budget: w.priceLimit ? `${w.priceLimit} ₽` : null,
        tags: [],
        publishedAt: w.date_create
          ? safeDate(`${String(w.date_create).replace(" ", "T")}+03:00`)
          : null,
      }))
      .filter((o) => Boolean(o.title && o.externalId));
  },
};
