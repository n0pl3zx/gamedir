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

const GAME_SOURCES = new Set([
  "Игромания", "Игромания: статьи", "3DNews: игры", "DTF", "DTF: всё",
  "StopGame", "StopGame: всё", "StopGame: лента", "StopGame: новости",
  "Playground", "Playground: статьи", "Esports.ru",
  "GameDev", "GameDev: новости", "GameDev: статьи",
  "Eurogamer", "Rock Paper Shotgun", "Reddit", "GamesIndustry.biz", "VGC",
  "JeuxVideo.com", "Everyeye", "Spaziogames"
]);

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
const sourceGrid = document.getElementById("sourceGrid");
const sourceCount = document.getElementById("sourceCount");
const topicGrid = document.getElementById("topicGrid");
const friendList = document.getElementById("friendList");
const profileSources = document.getElementById("profileSources");
const sortRow = document.getElementById("sortRow");
const infoBtn = document.getElementById("infoBtn");
const updatesPanel = document.getElementById("updatesPanel");
const updatesClose = document.getElementById("updatesClose");
const updatesList = document.getElementById("updatesList");
const newsSearch = document.getElementById("newsSearch");
const moreNews = document.getElementById("moreNews");
const savedList = document.getElementById("savedList");
const savedCount = document.getElementById("savedCount");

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
let topic = "all";
let sortMode = "new";
let searchQuery = "";
let visibleCount = 12;
let votes = readJSON("gamedir.votes.v1") || {};
let saved = readJSON("gamedir.saved.v1") || {};
let feedGeneratedAt = null;

function voteMarkup(item) {
  const value = votes[item.link] || 0;
  const key = esc(encodeURIComponent(item.link));
  return `
    <div class="vote" role="group" aria-label="Оценка новости">
      <button class="vote-btn${value === 1 ? " is-active" : ""}" type="button" data-vote="1" data-key="${key}" aria-label="Плюс" aria-pressed="${value === 1}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
      </button>
      <span class="vote-score">${value}</span>
      <button class="vote-btn${value === -1 ? " is-active" : ""}" type="button" data-vote="-1" data-key="${key}" aria-label="Минус" aria-pressed="${value === -1}">
        <svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(180deg)"><path d="M12 19V5M5 12l7-7 7 7"/></svg>
      </button>
    </div>`;
}

function saveMarkup(item) {
  const key = esc(encodeURIComponent(item.link));
  const active = Boolean(saved[item.link]);
  return `
    <button class="save-btn${active ? " is-active" : ""}" type="button" data-save="${key}" aria-label="${active ? "Убрать из сохранённого" : "Сохранить новость"}" aria-pressed="${active}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4V4Z"/></svg>
    </button>`;
}

async function renderSources() {
  const regions = await loadFeedData();
  const items = regions[region] || [];
  const counts = new Map();
  items.forEach((item) => counts.set(item.source, (counts.get(item.source) || 0) + 1));
  sourceGrid.innerHTML = [...counts].sort((a, b) => b[1] - a[1]).map(([name, count], index) => `
    <div class="source-card" style="--i:${Math.min(index, 8)}">
      <span class="source-avatar" aria-hidden="true">${esc(name[0] || "?")}</span>
      <span class="source-name">${esc(name)}</span>
      <span class="source-count">${count} ${pluralForm(count, "материал", "материала", "материалов")}</span>
    </div>`).join("");
  sourceCount.textContent = String(counts.size);
}

function renderWidgets() {
  const list = news.length ? news : feedRegions?.[region] || [];
  const counts = new Map();
  list.forEach((item) => counts.set(item.source, (counts.get(item.source) || 0) + 1));
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
  friendList.innerHTML = top.map(([name, count]) => `
    <li><span class="friend-avatar">${esc(name[0] || "?")}</span><span>${esc(name)} · ${count}</span></li>`).join("");
  profileSources.innerHTML = `Новостей: ${list.length}<br>Источников: ${counts.size}`;
}

function renderDiscussions() {
  const host = document.getElementById("discussionList");
  if (!host) return;
  const topics = [...getTopics()]
    .sort((a, b) => lastActivity(b) - lastActivity(a))
    .slice(0, 3);
  host.innerHTML = topics.length ? topics.map((topic) => `
    <a class="discussion-card" href="forum.html?thread=${topic.id}">
      <span class="discussion-meta">${esc(categoryName(topic.category))} · ${topic.replies.length} ${pluralForm(topic.replies.length, "ответ", "ответа", "ответов")}</span>
      <span class="discussion-title">${clean(topic.title)}</span>
      <span class="discussion-author">${clean(topic.author)} · ${esc(formatDate(lastActivity(topic)))}</span>
    </a>`).join("") : `
    <div class="discussion-empty">
      <p>Пока ни одной темы. Начните первое обсуждение.</p>
      <a class="cta" href="forum.html">Открыть форум</a>
    </div>`;
}

function renderSaved() {
  if (!savedList) return;
  const items = Object.values(saved).sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
  if (savedCount) savedCount.textContent = String(items.length);
  savedList.innerHTML = items.length ? items.map((item) => `
    <article class="saved-card">
      ${item.thumbnail ? `<img src="${esc(item.thumbnail)}" alt="" loading="lazy" decoding="async" fetchpriority="low">` : `<span class="saved-mark" aria-hidden="true">${esc((item.source || "?")[0])}</span>`}
      <div class="saved-body">
        <span class="saved-meta">${clean(item.source)} · ${esc(formatDate(item.pubDate))}</span>
        <a class="saved-title" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">${clean(item.title)}</a>
      </div>
      ${saveMarkup(item)}
    </article>`).join("") : `
    <div class="saved-empty">
      <p>Пока ничего не сохранено. Нажмите на закладку у новости.</p>
    </div>`;
}

function imageOrEmpty(item, className) {
  const url = item.thumbnail || item.image || item.enclosure?.link || "";
  if (url) {
    const cover = className === "cover-empty";
    return `<img src="${esc(url)}" alt="" loading="${cover ? "eager" : "lazy"}" decoding="async"${cover ? ' fetchpriority="high"' : ' fetchpriority="low"'}>`;
  }
  const initial = className === "thumb-empty" ? ` data-initial="${esc((item.source || "?")[0])}"` : "";
  return `<div class="${className}" aria-hidden="true"${initial}></div>`;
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
  newsFilters.innerHTML = `<details class="sources-more"><summary>Источники · ${sources.length}</summary><div class="sources-grid">${names.map((name) => chip(name === "Все" ? "all" : name, name)).join("")}</div></details>`;
}

function renderNews() {
  const needle = searchQuery.toLocaleLowerCase("ru");
  currentList = news.filter((item) => {
    if (newsSource !== "all" && item.source !== newsSource) return false;
    if (topic !== "all" && !item.title.toLocaleLowerCase("ru").includes(topic.toLocaleLowerCase("ru"))) return false;
    if (needle && !`${item.title} ${item.source}`.toLocaleLowerCase("ru").includes(needle)) return false;
    if (sortMode === "voted" && !votes[item.link]) return false;
    return true;
  });
  if (sortMode === "top") {
    currentList = [...currentList].sort((a, b) =>
      (votes[b.link] || 0) - (votes[a.link] || 0) || new Date(b.pubDate) - new Date(a.pubDate));
  }
  if (!currentList.length) {
    newsFeatured.innerHTML = `<div class="loading">${searchQuery ? "По запросу ничего не найдено" : "По этому фильтру пока нет материалов"}</div>`;
    newsList.innerHTML = "";
    if (moreNews) moreNews.hidden = true;
    return;
  }

  const first = currentList[0];
  newsFeatured.innerHTML = `
    <div class="featured-media">${imageOrEmpty(first, "cover-empty")}</div>
    <div class="featured-body">
      <p class="featured-tag"><span class="tag">В фокусе</span><span class="meta">${clean(first.source)} · ${esc(formatDate(first.pubDate))}</span></p>
      <h2>${clean(first.title)}</h2>
      <div class="featured-actions">
        <button class="cta" type="button" data-index="0">Читать здесь</button>
        ${voteMarkup(first)}
        ${saveMarkup(first)}
      </div>
    </div>`;
  newsFeatured.classList.remove("reveal");
  void newsFeatured.offsetWidth;
  newsFeatured.classList.add("reveal");

  newsList.innerHTML = currentList.slice(1, 1 + visibleCount).map((item, index) => `
    <li class="news-item" style="--i:${Math.min(index, 6)}">
      <button class="news-link" type="button" data-index="${index + 1}">
        ${imageOrEmpty(item, "thumb-empty")}
        <span>
          <span class="news-title">${clean(item.title)}</span>
          <span class="meta">${clean(item.source)} · ${esc(formatDate(item.pubDate))}</span>
        </span>
      </button>
      <div class="item-actions">
        ${voteMarkup(item)}
        ${saveMarkup(item)}
      </div>
    </li>`).join("");
  if (moreNews) moreNews.hidden = currentList.length <= 1 + visibleCount;
}

function loadFeedData() {
  if (!feedDataPromise) {
    feedDataPromise = fetch("feeds.json?v=2", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : { regions: {} })
      .then((data) => {
        feedRegions = data.regions || {};
        feedGeneratedAt = data.generatedAt || null;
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
  const seenTitles = new Set();
  news = news.filter((item) => {
    const titleKey = decode(item.title || "").toLocaleLowerCase("ru").replace(/\s+/g, " ").trim();
    if (!titleKey) return true;
    if (seenTitles.has(titleKey)) return false;
    seenTitles.add(titleKey);
    return true;
  });

  const count = new Set(news.map((item) => item.source)).size;
  regionNote.textContent = `Источники: ${REGION_LABELS[region]} · ${count} ${pluralForm(count, "источник", "источника", "источников")}`;
  footerSources.textContent = `Ленты: ${count} ${pluralForm(count, "источник", "источника", "источников")} · обновляются скриптом`;
  newsError.hidden = true;
  newsTime.textContent = `Обновлено ${timeFmt.format(new Date())}`;
  renderNews();
  await renderSources();
  renderWidgets();
  renderUpdates();
  document.dispatchEvent(new Event("appReady"));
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

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-vote]");
  if (!button) return;
  const link = decodeURIComponent(button.dataset.key);
  const direction = Number(button.dataset.vote);
  if (votes[link] === direction) delete votes[link];
  else votes[link] = direction;
  writeJSON("gamedir.votes.v1", votes);
  renderNews();
  const fresh = document.querySelector(`[data-key="${button.dataset.key}"]`);
  fresh?.closest(".vote")?.querySelector(".vote-score")?.classList.add("is-bump");
});

document.addEventListener("click", (event) => {
  const button = event.target.closest("[data-save]");
  if (!button) return;
  const link = decodeURIComponent(button.dataset.save);
  if (saved[link]) {
    delete saved[link];
  } else {
    const item = news.find((entry) => entry.link === link);
    if (!item) return;
    saved[link] = {
      title: item.title,
      source: item.source,
      link: item.link,
      pubDate: item.pubDate,
      thumbnail: item.thumbnail || item.image || item.enclosure?.link || ""
    };
  }
  writeJSON("gamedir.saved.v1", saved);
  document.querySelectorAll(`[data-save="${button.dataset.save}"]`).forEach((node) => {
    const active = Boolean(saved[link]);
    node.classList.toggle("is-active", active);
    node.setAttribute("aria-pressed", String(active));
    node.setAttribute("aria-label", active ? "Убрать из сохранённого" : "Сохранить новость");
  });
  renderSaved();
});

let searchTimer;
newsSearch?.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    searchQuery = newsSearch.value.trim();
    visibleCount = 12;
    closeReader();
    renderNews();
  }, 150);
});

moreNews?.addEventListener("click", () => {
  visibleCount += 12;
  renderNews();
});

sortRow.addEventListener("click", (event) => {
  const button = event.target.closest("[data-sort]");
  if (!button) return;
  sortMode = button.dataset.sort;
  sortRow.querySelectorAll(".sort-chip").forEach((chip) => {
    const active = chip === button;
    chip.classList.toggle("is-active", active);
    chip.setAttribute("aria-pressed", String(active));
  });
  renderNews();
});

function renderUpdates() {
  const entries = [
    [feedGeneratedAt ? formatDate(feedGeneratedAt) : "Сегодня", "Ленты обновлены автоматически: исходники и полные тексты статей пересобраны."],
    ["15 дек 2026", "Обновление дизайна: Inter Tight и JetBrains Mono вместо вторичных шрифтов, глубже стекло, меньше размытия на длинных списках."],
    ["15 дек 2026", "Главному заголовку «Новости игр» возвращён прежний шрифт Unbounded."],
    ["15 дек 2026", "Временный вечерний скин в стиле Вайс-Сити: неоновый закат и фотофон, действует до 11 января."],
    ["10 дек 2026", "Поиск по ленте, кнопка «Показать ещё» и раздел «Сохранённое» с закладками."],
    ["10 дек 2026", "Нейтральная палитра вместо лайма, стекло с бликами, следящими за курсором, и переключатель светлой/тёмной темы."],
    ["10 дек 2026", "Liquid glass: полупрозрачные панели, размытие фона и живой градиентный фон."],
    ["10 дек 2026", "Светлая Material-тема с мягкими скруглениями, анимированные волны на фоне, тональные акценты и больше движения в карточках."],
    ["7 дек 2026", "Новый фирменный дизайн: консольная библиотека, лаймовый акцент и срезанные углы. Темы MySpace и Reddit удалены."],
    ["30 ноя 2026", "Добавлены разделы «Источники» и «Темы»."],
    ["30 ноя 2026", "Появилась сортировка ленты и голосование за материалы."]
  ];
  updatesList.innerHTML = entries.map(([date, text]) => `
    <li><span class="update-date">${esc(date)}</span><span class="update-text">${esc(text)}</span></li>`).join("");
}

function setUpdates(open) {
  updatesPanel.hidden = !open;
  infoBtn.setAttribute("aria-expanded", String(open));
}

infoBtn.addEventListener("click", () => setUpdates(updatesPanel.hidden));
updatesClose.addEventListener("click", () => setUpdates(false));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !updatesPanel.hidden) setUpdates(false);
});

topicGrid.addEventListener("click", (event) => {
  const button = event.target.closest("[data-topic]");
  if (!button) return;
  topic = button.dataset.topic;
  topicGrid.querySelectorAll(".topic-chip").forEach((chip) => {
    const active = chip === button;
    chip.classList.toggle("is-active", active);
    chip.setAttribute("aria-pressed", String(active));
  });
  renderNews();
  document.getElementById("news").scrollIntoView({ behavior: "smooth", block: "start" });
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
  await renderSources();
  renderWidgets();
});

renderDiscussions();
renderSaved();
window.addEventListener("storage", (event) => {
  if (event.key === FORUM_KEY) renderDiscussions();
});
setupCommon();
loadFeedData();
loadFullTexts();

(async () => {
  region = await detectRegion();
  detected = true;
  await loadNews();
  buildFilters();
  await renderSources();
  renderWidgets();
})();
