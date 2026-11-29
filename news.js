const FEED_SETS = {
  ru: [
    { name: "Игромания", url: "https://www.igromania.ru/rss/news.rss" },
    { name: "3DNews", url: "https://3dnews.ru/news/rss" }
  ],
  en: [
    { name: "Eurogamer", url: "https://www.eurogamer.net/feed/news" },
    { name: "Rock Paper Shotgun", url: "https://www.rockpapershotgun.com/feed" },
    { name: "Reddit", url: "https://www.reddit.com/r/gaming/.rss" }
  ],
  de: [
    { name: "ComputerBase", url: "https://www.computerbase.de/rss/news.xml" },
    { name: "Eurogamer", url: "https://www.eurogamer.net/feed/news" }
  ],
  fr: [
    { name: "JeuxVideo.com", url: "https://www.jeuxvideo.com/rss/rss.xml" },
    { name: "Eurogamer", url: "https://www.eurogamer.net/feed/news" }
  ],
  it: [
    { name: "Everyeye", url: "https://www.everyeye.it/rss/" },
    { name: "Spaziogames", url: "https://www.spaziogames.it/feed" }
  ],
  es: [], pl: [], pt: [], tr: [], jp: [], kr: [], in: [], xx: []
};

const EN_FEEDS = FEED_SETS.en;
for (const key of ["es", "pl", "pt", "tr", "jp", "kr", "in", "xx"]) FEED_SETS[key] = EN_FEEDS;

const REGION_LABELS = {
  ru: "Россия", en: "США и Великобритания", de: "Германия",
  fr: "Франция", it: "Италия", es: "Испания (англоязычные ленты)",
  pl: "Польша (англоязычные ленты)", pt: "Бразилия (англоязычные ленты)",
  tr: "Турция (англоязычные ленты)", jp: "Япония (англоязычные ленты)",
  kr: "Корея (англоязычные ленты)", in: "Индия (англоязычные ленты)",
  xx: "Другие страны"
};
const GAME_SOURCES = new Set([
  "Игромания", "Игромания: статьи", "3DNews: игры", "DTF", "DTF: всё",
  "StopGame", "StopGame: всё", "StopGame: лента", "StopGame: новости",
  "Playground", "Playground: статьи", "Esports.ru",
  "GameDev", "GameDev: новости", "GameDev: статьи",
  "Eurogamer", "Rock Paper Shotgun", "Reddit", "GamesIndustry.biz", "VGC",
  "JeuxVideo.com", "Everyeye", "Spaziogames"
]);

const COUNTRY_REGION = {
  RU: "ru", BY: "ru", KZ: "ru", UA: "ru", AM: "ru", KG: "ru",
  DE: "de", AT: "de", CH: "de", LI: "de",
  FR: "fr", BE: "fr", LU: "fr",
  IT: "it", SM: "it",
  ES: "es", MX: "es", AR: "es", CL: "es", CO: "es",
  PL: "pl", BR: "pt", PT: "pt", TR: "tr", JP: "jp", KR: "kr", IN: "in",
  US: "en", GB: "en", CA: "en", AU: "en", NZ: "en", IE: "en"
};

const newsFeatured = document.getElementById("newsFeatured");
const newsList = document.getElementById("newsList");
const newsError = document.getElementById("newsError");
const newsTime = document.getElementById("newsTime");
const newsFilters = document.getElementById("newsFilters");
const regionSelect = document.getElementById("regionSelect");
const regionNote = document.getElementById("regionNote");
const reader = document.getElementById("reader");
const readerContent = document.getElementById("readerContent");
const newsLayout = document.querySelector(".news-layout");
const footerSources = document.getElementById("footerSources");

const ALLOWED_TAGS = new Set([
  "P", "BR", "H2", "H3", "H4", "UL", "OL", "LI", "STRONG", "B", "EM", "I",
  "A", "IMG", "BLOCKQUOTE", "FIGURE", "FIGCAPTION", "SPAN", "DIV"
]);

let news = [];
let currentList = [];
let newsSource = "all";
let region = "en";
let detected = false;
let fullTexts = {};
let articlesPromise = null;
let openArticle = null;
let feedRegions = null;
let feedDataPromise = null;

function sanitize(html) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  doc.querySelectorAll("script,style,iframe,object,embed,form,input,button,svg,nav,footer").forEach((node) => node.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    if (["H2", "H3", "H4"].includes(el.tagName)) {
      const paragraph = doc.createElement("p");
      const strong = doc.createElement("strong");
      strong.innerHTML = el.innerHTML;
      paragraph.appendChild(strong);
      el.replaceWith(paragraph);
      return;
    }
    if (!ALLOWED_TAGS.has(el.tagName)) {
      el.replaceWith(...el.childNodes);
      return;
    }
    [...el.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || ["style", "class", "id"].includes(name)) {
        el.removeAttribute(attr.name);
        return;
      }
      if ((name === "href" || name === "src") && !/^https?:\/\//i.test(attr.value)) {
        el.removeAttribute(attr.name);
      }
    });
    if (el.tagName === "A") {
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
    }
    if (el.tagName === "IMG") {
      el.setAttribute("loading", "lazy");
      el.removeAttribute("width");
      el.removeAttribute("height");
    }
  });
  return doc.body.innerHTML;
}

function imageOrEmpty(item, className) {
  const url = item.thumbnail || item.image || item.enclosure?.link || "";
  return url
    ? `<img src="${esc(url)}" alt="" loading="lazy" width="640" height="360">`
    : `<div class="${className}" aria-hidden="true"></div>`;
}

function buildFilters() {
  const fromNews = [...new Set(news.map((item) => item.source))];
  const sources = fromNews.length ? fromNews : FEED_SETS[region].map((feed) => feed.name);
  if (!sources.includes(newsSource)) newsSource = "all";

  const chip = (value, label) => {
    const active = value === newsSource;
    return `<button class="chip${active ? " is-active" : ""}" type="button" data-source="${esc(value)}" aria-pressed="${active}">${esc(label)}</button>`;
  };
  const names = ["Все", ...sources];
  const visible = names.slice(0, 6);
  const rest = names.slice(6);
  newsFilters.innerHTML = visible.map((name) => chip(name === "Все" ? "all" : name, name)).join("")
    + (rest.length ? `<details class="sources-more"><summary>Ещё ${rest.length} источников</summary><div class="sources-grid">${rest.map((name) => chip(name, name)).join("")}</div></details>` : "");
}

function renderNews() {
  currentList = newsSource === "all" ? news : news.filter((item) => item.source === newsSource);
  if (!currentList.length) {
    newsFeatured.innerHTML = '<div class="loading">Для этого источника новостей пока нет материалов</div>';
    newsList.innerHTML = "";
    return;
  }

  const first = currentList[0];
  newsFeatured.innerHTML = `
    <div class="featured-media">${imageOrEmpty(first, "cover-empty")}</div>
    <div class="featured-body">
      <p class="meta">${clean(first.source)} · ${esc(formatDate(first.pubDate))}</p>
      <h2>${clean(first.title)}</h2>
      <button class="cta" type="button" data-index="0">Читать здесь</button>
    </div>`;
  newsFeatured.classList.remove("reveal");
  void newsFeatured.offsetWidth;
  newsFeatured.classList.add("reveal");

  newsList.innerHTML = currentList.slice(1, 9).map((item, index) => `
    <li class="news-item" style="--i:${Math.min(index, 6)}">
      <button class="news-link" type="button" data-index="${index + 1}">
        ${imageOrEmpty(item, "thumb-empty")}
        <span>
          <span class="news-title">${clean(item.title)}</span>
          <span class="meta">${clean(item.source)} · ${esc(formatDate(item.pubDate))}</span>
        </span>
      </button>
    </li>`).join("");
}

function loadFeedData() {
  if (!feedDataPromise) {
    feedDataPromise = fetch("feeds.json?v=2", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : { regions: {} })
      .then((data) => {
        feedRegions = data.regions || {};
        return feedRegions;
      })
      .catch(() => ({}));
  }
  return feedDataPromise;
}

function loadFullTexts() {
  if (!articlesPromise) {
    articlesPromise = fetch("articles.json?v=1", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : { articles: {} })
      .then((data) => {
        fullTexts = data.articles || {};
        return fullTexts;
      })
      .catch(() => ({}));
  }
  return articlesPromise;
}

async function applyFullText(item) {
  await loadFullTexts();
  if (reader.hidden || openArticle !== item.link) return;
  const entry = fullTexts[item.link];
  if (!entry?.text) return;
  const target = document.getElementById("readerText");
  const badge = document.getElementById("readerBadge");
  if (target) target.innerHTML = sanitize(entry.text);
  if (badge) badge.textContent = "Полный текст";
}

function openReader(index) {
  const item = currentList[index];
  if (!item) return;
  openArticle = item.link;
  const text = sanitize(item.content || item.description || "");
  readerContent.innerHTML = `
    <p class="meta">${clean(item.source)} · ${esc(formatDate(item.pubDate))} · <span class="reader-badge" id="readerBadge">Выдержка из ленты</span></p>
    <h2>${clean(item.title)}</h2>
    ${imageOrEmpty(item, "cover-empty")}
    <div class="reader-text" id="readerText">${text || "<p>В ленте нет текста — откройте оригинал по ссылке ниже.</p>"}</div>
    <a class="cta" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">Открыть оригинал</a>`;
  newsLayout.hidden = true;
  newsFilters.hidden = true;
  reader.hidden = false;
  applyFullText(item);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  reader.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}

function closeReader() {
  openArticle = null;
  reader.hidden = true;
  newsLayout.hidden = false;
  newsFilters.hidden = false;
}

async function detectRegion() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const data = await (await fetch("https://ipwho.is/", { signal: controller.signal, cache: "no-store" })).json();
    clearTimeout(timer);
    if (data.country_code) return COUNTRY_REGION[data.country_code] || "en";
  } catch {
    /* определяем по языку браузера */
  }
  const lang = (navigator.language || "en").slice(0, 2).toLowerCase();
  if (["ru", "uk", "be"].includes(lang)) return "ru";
  if (lang === "de") return "de";
  if (lang === "fr") return "fr";
  if (lang === "it") return "it";
  if (["es", "ca"].includes(lang)) return "es";
  if (lang === "pl") return "pl";
  if (["pt", "br"].includes(lang)) return "pt";
  if (lang === "tr") return "tr";
  if (lang === "ja") return "jp";
  if (lang === "ko") return "kr";
  if (lang === "hi") return "in";
  return "en";
}

async function fetchFeed(feed) {
  const url = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feed.url)}&count=6`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (data.status !== "ok") throw new Error(data.message || "Плохой ответ ленты");
    return (data.items || []).map((item) => ({
      title: item.title,
      link: item.link,
      pubDate: item.pubDate,
      content: String(item.content || "").slice(0, 20000),
      description: String(item.description || "").slice(0, 20000),
      thumbnail: item.thumbnail || "",
      image: item.image || "",
      enclosure: item.enclosure ? { link: item.enclosure.link } : null,
      source: feed.name
    }));
  } finally {
    clearTimeout(timer);
  }
}

async function fetchNews() {
  const items = [];
  for (const feed of FEED_SETS[region]) {
    try {
      items.push(...await fetchFeed(feed));
    } catch {
      /* одна лента не ломает страницу */
    }
  }
  if (!items.length) throw new Error("Нет доступных лент");
  return items;
}

async function loadNews(force = false) {
  const key = `gamedir.news.v7::${region}`;
  const cached = readJSON(key);
  const fresh = cached && Date.now() - cached.savedAt < 15 * 60 * 1000 && cached.items?.length;
  if (fresh && !force) {
    news = cached.items;
  } else {
    newsFeatured.innerHTML = '<div class="loading">Подбираем актуальную новость…</div>';
    try {
      const regions = await loadFeedData();
      news = regions[region]?.length ? regions[region] : await fetchNews();
      writeJSON(key, { savedAt: Date.now(), items: news });
    } catch {
      newsError.hidden = false;
      newsTime.textContent = "Лента недоступна";
      newsFeatured.innerHTML = '<div class="loading">Новости не загрузились</div>';
      newsList.innerHTML = "";
      return;
    }
  }

  const seen = new Set();
  news = news.filter((item) => {
    const key = `${item.source}|${item.link}`;
    if (!item.link || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
  news.sort((a, b) => Number(GAME_SOURCES.has(b.source)) - Number(GAME_SOURCES.has(a.source)));

  const count = new Set(news.map((item) => item.source)).size;
  regionNote.textContent = `Источники: ${REGION_LABELS[region]} · ${count} ${pluralForm(count, "источник", "источника", "источников")}`;
  footerSources.textContent = `Ленты: ${count} ${pluralForm(count, "источник", "источника", "источников")} · обновляются скриптом`;
  newsError.hidden = true;
  newsTime.textContent = `Обновлено ${timeFmt.format(new Date())}`;
  renderNews();
}

newsFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-source]");
  if (!button) return;
  newsSource = button.dataset.source;
  newsFilters.querySelectorAll(".chip").forEach((chip) => {
    const active = chip === button;
    chip.classList.toggle("is-active", active);
    chip.setAttribute("aria-pressed", String(active));
  });
  closeReader();
  renderNews();
});

newsFeatured.addEventListener("click", (event) => {
  const button = event.target.closest("[data-index]");
  if (button) openReader(Number(button.dataset.index));
});

newsList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-index]");
  if (button) openReader(Number(button.dataset.index));
});

document.getElementById("readerBack").addEventListener("click", closeReader);
document.getElementById("newsRetry").addEventListener("click", () => loadNews(true));

regionSelect.addEventListener("change", async () => {
  const choice = regionSelect.value;
  region = choice === "auto" ? await detectRegion() : choice;
  detected = choice !== "auto";
  regionNote.textContent = detected ? `Источники: ${REGION_LABELS[region]}` : "Определяем регион…";
  newsSource = "all";
  news = [];
  closeReader();
  await loadNews(true);
  buildFilters();
});

setupCommon();
loadFeedData();
loadFullTexts();

(async () => {
  region = await detectRegion();
  detected = true;
  await loadNews();
  buildFilters();
})();
