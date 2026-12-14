const BOUNDARY_STOP_WORDS = ["erid"];

const PHRASE_STOP_WORDS = [
  "переходите в бота",
  "легкие подработки",
  "реклама в канале",
  "купить рекламу",
  "подписывайся",
  "казино",
  "ставки на спорт",
  "букмекер",
  "арбитраж",
  "криптообмен",
  "менеджер wb",
  "халявные",
  "https://telegram.me/",
  "запустить этот бот",
  "запускают этого бота",
  "запускает этого бота",
  "запусти бот",
  "ищи клиентов",
  "лидоскоп",
  "давайте знакомиться",
  "мои направления",
  "чем могу быть",
  "помогаю предпринимателям",
  "запустить обучение",
  "пройти инструктаж",
  "пошаговой инструкц",
  "высшее образование",
  "высшего образован",
  "ничего программировать не нужно",
  "не грузить мозги",
  "на окладе",
  "офисным окладом",
  "любимую работу",
  "любимую» работу",
  "проверяет наставник",
  "ученики работают",
  "мои ученики",
  "в первый месяц",
  "средняя зарплата",
  "за короткий опрос",
  "пройди один опрос",
  "доступ к другим опросам",
  "забери заработок",
  "выводи на карту",
  "опрос в день",
  "ищу работу",
  "хочешь работать",
  "хочу в команду",
  "зарабатывать от",
  "зарабатывают 40",
  "рублей в месяц",
  "читатьбольше",
  "вам доступны",
].map((w) => normalizeText(w.trim()));

const TOKEN_SYNONYMS: Record<string, readonly string[]> = {
  тг: ["тг", "tg", "телеграм", "telegram"],
  tg: ["тг", "tg", "телеграм", "telegram"],
  телеграм: ["тг", "tg", "телеграм", "telegram"],
  telegram: ["тг", "tg", "телеграм", "telegram"],
  телеграмм: ["тг", "tg", "телеграм", "telegram"],
  бот: ["бот", "bot"],
  bot: ["бот", "bot"],
  чатбот: ["чатбот", "чат-бот", "бот", "bot"],
  сайт: ["сайт", "лендинг", "landing", "веб-сайт", "вебсайт"],
  лендинг: ["лендинг", "landing", "сайт"],
  дизайн: [
    "дизайн",
    "figma",
    "фигма",
    "ui/ux",
    "ux/ui",
    "инфографик",
    "карточк",
  ],
  figma: ["figma", "фигма", "дизайн"],
  фигма: ["figma", "фигма", "дизайн"],
  видео: ["видео", "монтаж", "видеомонтаж", "reels", "рилс", "shorts", "шортс"],
  монтаж: [
    "монтаж",
    "видеомонтаж",
    "reels",
    "рилс",
    "shorts",
    "шортс",
    "видео",
  ],
  видеомонтаж: ["видеомонтаж", "монтаж", "reels", "рилс", "shorts", "шортс"],
  smm: ["smm", "смм", "таргет", "продвижен"],
  смм: ["smm", "смм", "таргет", "продвижен"],
  копирайтинг: ["копирайт", "текст", "редакт", "стать"],
  копирайт: ["копирайт", "текст", "редакт", "стать"],
  парсер: ["парсер", "парсинг", "скрапинг", "scraping"],
  парсинг: ["парсер", "парсинг", "скрапинг", "scraping"],
  ai: ["нейросет", "gpt", "chatgpt", "midjourney", "ai", "ии"],
  ии: ["нейросет", "gpt", "chatgpt", "midjourney", "ai", "ии"],
  нейросети: ["нейросет", "gpt", "chatgpt", "midjourney", "ai", "ии"],
  react: ["react", "реакт", "next", "nextjs"],
  реакт: ["react", "реакт", "next", "nextjs"],
  python: ["python", "питон", "django", "fastapi", "aiogram"],
  питон: ["python", "питон", "django", "fastapi", "aiogram"],
  node: ["node", "nodejs", "typescript", "grammy"],
  nodejs: ["node", "nodejs", "typescript", "grammy"],
  "1с": ["1с", "1c"],
  "1c": ["1с", "1c"],
};

const TAG_ALIASES: Record<string, string> = {
  tg_bots: "тг бот",
};

const boundaryStopRegexes = BOUNDARY_STOP_WORDS.map((word) => ({
  word,
  regex: new RegExp(
    `(^|[^a-zа-я0-9])${escapeRegExp(word)}([^a-zа-я0-9]|$)`,
    "i",
  ),
}));

const prefixRegexCache = new Map<string, RegExp>();

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeText(text: string): string {
  return text.toLowerCase().replaceAll("ё", "е");
}

function getPrefixRegex(term: string): RegExp {
  let cached = prefixRegexCache.get(term);
  if (!cached) {
    cached = new RegExp(`(^|[^a-zа-я0-9])${escapeRegExp(term)}`, "i");
    prefixRegexCache.set(term, cached);
  }
  return cached;
}

function stemRussianToken(token: string): string {
  if (token.length < 5 || !/[а-я]/.test(token)) {
    return token;
  }
  return token.replace(
    /(ами|ями|ого|его|ому|ему|ыми|ими|ов|ев|ей|ой|ом|ем|ах|ях|ий|ая|ое|ые|ых|их|ть|а|я|у|ю|е|ы|и|о)$/,
    "",
  );
}

function expandTokenVariants(token: string): string[] {
  const synonyms = TOKEN_SYNONYMS[token];
  if (synonyms) {
    return [...synonyms];
  }
  const stem = stemRussianToken(token);
  if (stem.length >= 3 && stem !== token) {
    return [token, stem];
  }
  return [token];
}

export function findStopWord(normalizedHaystack: string): string | null {
  for (const { word, regex } of boundaryStopRegexes) {
    if (regex.test(normalizedHaystack)) {
      return word;
    }
  }
  for (const phrase of PHRASE_STOP_WORDS) {
    if (normalizedHaystack.includes(phrase)) {
      return phrase;
    }
  }
  return null;
}

export function matchesTag(
  normalizedHaystack: string,
  rawTag: string,
): boolean {
  const normalized = normalizeText(rawTag.trim());
  if (!normalized) return false;

  const aliased = TAG_ALIASES[normalized] ?? normalized;
  const tokens = aliased.split(/[\s_/-]+/).filter(Boolean);
  if (tokens.length === 0) return false;

  return tokens.every((token) => {
    const variants = expandTokenVariants(token);
    return variants.some((variant) =>
      getPrefixRegex(variant).test(normalizedHaystack),
    );
  });
}

export function matchesAnyTag(
  normalizedHaystack: string,
  tags: readonly string[],
): boolean {
  return tags.some((tag) => matchesTag(normalizedHaystack, tag));
}
