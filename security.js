const newsFeatured = document.getElementById("newsFeatured");
const newsList = document.getElementById("newsList");
const newsError = document.getElementById("newsError");
const newsTime = document.getElementById("newsTime");
const newsFilters = document.getElementById("newsFilters");
const regionSelect = document.getElementById("regionSelect");
const regionNote = document.getElementById("regionNote");
const reader = document.getElementById("reader");
const readerContent = document.getElementById("readerContent");
const footerSources = document.getElementById("footerSources");
const newsLayout = document.querySelector(".news-layout");

let items = [];
let currentList = [];
let category = "all";
let region = "en";
let fullTexts = {};
let articlesPromise = null;
let openLink = null;
let feedRegions = null;
let feedDataPromise = null;

function imageOrEmpty(item, className) {
  const url = item.thumbnail || item.image || item.enclosure?.link || "";
  return url
    ? `<img src="${esc(url)}" alt="" loading="lazy" width="640" height="360">`
    : `<div class="${className}" aria-hidden="true"></div>`;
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

function buildFilters() {
  const names = ["Все", "Пентест", "Хакинг"];
  newsFilters.innerHTML = names.map((name) => {
    const value = name === "Все" ? "all" : name === "Пентест" ? "pentest" : "hacking";
    const active = value === category;
    return `<button class="chip${active ? " is-active" : ""}" type="button" data-category="${value}" aria-pressed="${active}">${name}</button>`;
  }).join("");
}

function renderNews() {
  currentList = category === "all" ? items : items.filter((item) => item.category === category);
  if (!currentList.length) {
    newsFeatured.innerHTML = '<div class="loading">В этой теме пока нет материалов</div>';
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

async function applyFullText(item) {
  await loadFullTexts();
  if (reader.hidden || openLink !== item.link) return;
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
  openLink = item.link;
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
  openLink = null;
  reader.hidden = true;
  newsLayout.hidden = false;
  newsFilters.hidden = false;
}

async function loadNews(force = false) {
  const key = `gamedir.security.v1::${region}`;
  const cached = readJSON(key);
  const fresh = cached && Date.now() - cached.savedAt < 15 * 60 * 1000 && cached.items?.length;
  if (fresh && !force) {
    items = cached.items;
  } else {
    newsFeatured.innerHTML = '<div class="loading">Подбираем актуальную новость…</div>';
    try {
      const regions = await loadFeedData();
      items = regions[`sec:${region}`]?.length ? regions[`sec:${region}`] : (regions["sec:en"] || []);
      if (!items.length) throw new Error("Нет лент");
      writeJSON(key, { savedAt: Date.now(), items });
    } catch {
      newsError.hidden = false;
      newsTime.textContent = "Лента недоступна";
      newsFeatured.innerHTML = '<div class="loading">Новости не загрузились</div>';
      newsList.innerHTML = "";
      return;
    }
  }

  const seen = new Set();
  items = items.filter((item) => {
    const keyLink = `${item.source}|${item.link}`;
    if (!item.link || seen.has(keyLink)) return false;
    seen.add(keyLink);
    return true;
  }).sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

  const sources = new Set(items.map((item) => item.source));
  regionNote.textContent = `Источники: ${REGION_LABELS[region]} · ${sources.size} ${pluralForm(sources.size, "источник", "источника", "источников")}`;
  footerSources.textContent = `Ленты: ${sources.size} ${pluralForm(sources.size, "источник", "источника", "источников")} · обновляются скриптом`;
  newsError.hidden = true;
  newsTime.textContent = `Обновлено ${timeFmt.format(new Date())}`;
  renderNews();
}

newsFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  category = button.dataset.category;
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
  regionNote.textContent = choice === "auto" ? "Определяем регион…" : `Источники: ${REGION_LABELS[region]}`;
  category = "all";
  items = [];
  closeReader();
  await loadNews(true);
  buildFilters();
});

setupCommon();
loadFeedData();
loadFullTexts();

(async () => {
  region = await detectRegion();
  await loadNews();
  buildFilters();
})();
