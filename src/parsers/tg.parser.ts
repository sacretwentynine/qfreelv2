import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";

const TG_CHANNELS = [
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
  "hmoffice",
  "workitkz",
  "it_jobs_kz",
  "ml_jobs_kz",
  "vakankz",
  "arbitans",
  "jobmar",
]; // channels for parse

export const tgParser: OrderParser = {
  source: "tg",
  async parse() {
    const orders: ParsedOrder[] = [];
    for (const channel of TG_CHANNELS) {
      try {
        const res = await fetch(`https://t.me/s/${channel}`, {
          headers: { "User-Agent": "Mozilla/5.0" },
        });

        if (!res.ok) throw new Error(`tg RSS error: ${res.status}`);
        const html = await res.text();
        const $ = load(html);
        $(".tgme_widget_message").each((_, el) => {
          const url = $(el)
            .find(".tgme_widget_message_date")
            .attr("href")
            ?.trim();
          const text = $(el).find(".tgme_widget_message_text").text().trim();
          if (!url || !text) return;

          const externalId = $(el).attr("data-post") ?? url;
          const dateStr = $(el)
            .find(".tgme_widget_message_date time")
            .attr("datetime");
          orders.push({
            source: "tg",
            externalId,
            url,
            title: text.split("\n")[0].slice(0, 100),
            description: text.slice(0, 600),
            budget: null,
            tags: [],
            publishedAt: dateStr ? new Date(dateStr) : null,
          });
        });
      } catch (error) {
        console.error(`TG parser error (${channel}):`, error);
      }
    }
    return orders;
  },
};
