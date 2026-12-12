export const ALL_SOURCES = [
  { id: "tg", label: "Telegram", banner: "assets/tg.jpg" },
  { id: "kwork", label: "Kwork", banner: "assets/kwork.jpg" },
  {
    id: "freelancehunt",
    label: "Freelancehunt",
    banner: "assets/freelancehunt.jpg",
  },
  { id: "fl", label: "FL.ru", banner: "assets/fl.jpg" },
  {
    id: "freelanceru",
    label: "Freelance.ru",
    banner: "assets/freelanceru.jpg",
  },
  {
    id: "freelancekz",
    label: "Freelance.kz",
    banner: "assets/freelancekz.jpg",
  },
] as const;

export const SOURCE_IDS = new Set<string>(ALL_SOURCES.map((s) => s.id));
