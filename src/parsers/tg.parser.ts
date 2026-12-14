import { load } from "cheerio";
import type { OrderParser, ParsedOrder } from "./types.js";
import { safeDate } from "../utils/date.js";
import { htmlToText } from "../utils/html.js";
import { logger } from "../utils/logger.js";

export const TG_CHANNELS = [
  // Общий фриланс и удалёнка
  "sova_freelance",
  "FreelanceBay",
  "digitaltender",
  "Koteyka_Freelancer",
  "vakansi_rus",
  "FreelanceMirr",
  "freelance7",
  "cgAIFreelance",
  "hmoffice",
  "freetasks",
  "freelancce",
  "vacancysmm",
  "GetClient",
  "jobs_start",
  "frilans",
  "FRILANSb",
  "frilanss",

  // Казахстан
  "workitkz",
  "it_jobs_kz",
  "ml_jobs_kz",
  "vakankz",
  "arbitans",
  "jobmar",

  // Новые: общий фриланс и биржи в ТГ
  "pabotnik_goda",
  "distworkru",
  "freten",
  "takoyfreelance",
  "fr_free",
  "freelanceevsem",
  "frilans_na_legke",
  "frilancekomfort",
  "remote_w0rk",
  "aivacancychannel", // AI-дизайн, нейросети, AI-видео

  // Новые: дизайн (UI/UX, графика, карточки, инфографика)
  "designs_job",
  "designwork_vacansii",
  "designer_ru",
  "designer_ru_work",
  "designvacancy",

  // Новые: видеомонтаж, Reels/Shorts, моушн, продакшн
  "searcheditorr",
  "editors_video",
  "prodjob",
  "motionhunter",
  "mskeventjob",

  // Новые: тексты, копирайтинг, редактура, SMM
  "textodromo",
  "self_ma",
  "freelancechoice",
]; // channels for parse
const BATCH_SIZE = 5;

async function parseChannel(
  channel: string,
): Promise<{ orders: ParsedOrder[]; failed: boolean }> {
  try {
    const res = await fetch(`https://t.me/s/${channel}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) throw new Error(`TG fetch error: ${res.status}`);
    const html = await res.text();
    const $ = load(html);
    const channelOrders: ParsedOrder[] = [];

    $(".tgme_widget_message").each((_, el) => {
      const url = $(el).find(".tgme_widget_message_date").attr("href")?.trim();
      const rawHtml = $(el).find(".tgme_widget_message_text").html() ?? "";
      const text = htmlToText(rawHtml);
      if (!url || !text) return;

      const externalId = $(el).attr("data-post") ?? url;
      const dateStr = $(el)
        .find(".tgme_widget_message_date time")
        .attr("datetime");
      const firstLine = text.split("\n")[0] ?? text;

      channelOrders.push({
        source: "tg",
        externalId,
        url,
        title: firstLine.slice(0, 100),
        description: text.slice(0, 1500),
        budget: null,
        tags: [],
        publishedAt: safeDate(dateStr),
      });
    });

    return { orders: channelOrders, failed: false };
  } catch (error) {
    logger.warn(`TG parser error (${channel})`, {
      error: error instanceof Error ? error.message : String(error),
    });
    return { orders: [], failed: true };
  }
}

export const tgParser: OrderParser = {
  source: "tg",
  async parse() {
    const orders: ParsedOrder[] = [];
    let failedCount = 0;

    for (let i = 0; i < TG_CHANNELS.length; i += BATCH_SIZE) {
      const batch = TG_CHANNELS.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(batch.map(parseChannel));
      for (const r of results) {
        if (r.failed) failedCount++;
        orders.push(...r.orders);
      }
    }

    if (failedCount > 0) {
      logger.warn("TG parser partial failures", {
        failedCount,
        totalChannels: TG_CHANNELS.length,
        collected: orders.length,
      });
    }
    if (failedCount === TG_CHANNELS.length) {
      throw new Error(`Все ${TG_CHANNELS.length} TG-каналов недоступны`);
    }

    return orders;
  },
};
