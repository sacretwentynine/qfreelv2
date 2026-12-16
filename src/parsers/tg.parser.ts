import { load } from "cheerio";
import { OrderParser, ParsedOrder } from "./types.js";
import { parseDate } from "../utils/parseDate.js";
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
  "@FreelancehuntProjects",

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
  "zakazy_udalenka",
  "theyseeku",
  "udafrii",
  "frilanser_vacansii",
  "myresume_ru",
  "talentedpeoples",
  "g00djob4all",
  "workk_on",
  "WorksBCEM",
  "IRemoter",
  "projectxopencall",

  // Новые: IT, разработка, DevOps
  "freelancetg_dev",
  "freelancetg_web",
  "it_jobs_feed",
  "javascript_jobs_feed",
  "dou_jobs",
  "devops_jobs_feed",
  "habr_career",
  "zakazy_it",

  // Новые: дизайн (UI/UX, графика, карточки, инфографика)
  "designs_job",
  "designwork_vacansii",
  "designer_ru",
  "designer_ru_work",
  "designvacancy",
  "freelancetg_design",
  "WrkDesigners",
  "dsgn_vacancies",
  "zakaz_design",
  "infografikamptop",
  "postavchikimp",

  // Новые: видеомонтаж, Reels/Shorts, моушн, продакшн
  "searcheditorr",
  "editors_video",
  "prodjob",
  "motionhunter",
  "mskeventjob",
  "spbeventjob",
  "rueventjob",
  "vakansii_reelsmaker",

  // Новые: тексты, копирайтинг, редактура, SMM, маркетинг
  "textodromo",
  "self_ma",
  "freelancechoice",
  "freelancetg_smm",
  "hr_affiliate",
  "vdhl_good",
  "WrkWriter",
  "jobs_for_translators",
  "digital_jobster",
  "WrkSMMs",
]; // channels for parse
const BATCH_SIZE = 8;

async function parseChannel(channel: string): Promise<ParsedOrder[]> {
  const res = await fetch(`https://t.me/s/${channel}`, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(15_000),
  }); // fetch channel

  if (!res.ok) throw new Error(`TG fetch error: ${res.status}`);
  const html = await res.text();
  const $ = load(html);
  const channelOrders: ParsedOrder[] = [];

  $(".tgme_widget_message").each((_, el) => {
    const url = $(el).find(".tgme_widget_message_date").attr("href")?.trim();
    const text = $(el).find(".tgme_widget_message_text").text().trim();
    if (!url || !text) return;

    const externalId = $(el).attr("data-post") ?? url;
    const dateStr = $(el)
      .find(".tgme_widget_message_date time")
      .attr("datetime");

    channelOrders.push({
      source: "tg",
      externalId,
      url,
      title: text.split("\n")[0].slice(0, 100),
      description: text.slice(0, 600),
      budget: null,
      tags: [],
      publishedAt: parseDate(dateStr),
    });
  });

  return channelOrders;
}

export const tgParser: OrderParser = {
  source: "tg",
  async parse() {
    const orders: ParsedOrder[] = []; // массив для задач

    for (let i = 0; i < TG_CHANNELS.length; i += BATCH_SIZE) {
      // прибавляем к 0 batch_size и slice пока не достигнем length каналов
      const batch = TG_CHANNELS.slice(i, i + BATCH_SIZE);
      const settled = await Promise.allSettled(batch.map(parseChannel)); // возвращает promise и для каждого применяет parseChannel
      const fulfilled = settled.filter((s) => s.status === "fulfilled"); // возвращает только успешно выполненные промисы
      const results = fulfilled.map((f) => f.value); // возвращаем только value
      orders.push(...results.flat()); // убираем вложенность массивов(из [[order], [order]] в [order, order] )
    }

    return orders;
  },
};
